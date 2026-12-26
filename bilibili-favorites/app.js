        const LIBRARY = JSON.parse(document.getElementById('libraryData').textContent);
        const publicShelf = document.body.dataset.shelf === 'bilibili';
        const bilibiliStorageName = 'mjx1010.bilibiliFavorites.v1';
        const STATUS_LABELS = {
            '': '未标记',
            later: '待看',
            watching: '在看',
            watched: '已看',
            archived: '归档'
        };

        const ownedVideos = (LIBRARY.owned_folders || []).flatMap((folder) => folder.videos || []);
        const collections = LIBRARY.subscribed_collections || [];
        const follows = LIBRARY.follows || [];
        const uploaders = LIBRARY.uploaders || [];

        function prepareSearch(item, fields) {
            item._search = fields.filter(Boolean).join(' ').toLowerCase();
        }
        ownedVideos.forEach((video) => {
            prepareSearch(video, [
                video.title, video.bvid, video.uploader, video.uploader_mid,
                video.folder_name, video.category, video.fav_date
            ]);
        });
        collections.forEach((collection) => {
            const videoText = (collection.videos || []).map((video) => [video.title, video.bvid].join(' ')).join(' ');
            prepareSearch(collection, [
                collection.title, collection.creator, collection.creator_mid,
                collection.fid_or_sid, collection.category, collection.kind, videoText,
                collection.organize_status_label, collection.organize_action,
                collection.organize_group, collection.lab_name, collection.suggested_lab,
                collection.content_analysis, collection.official_intro, collection.syllabus_note,
                (collection.demo_ids || []).join(' '),
                collection.unsubscribed ? '已取消订阅' : '',
                collection.needs_official_syllabus ? '待官方课表' : '',
                collection.syllabus_incomplete ? '课表不完整' : '',
                (collection.organize_action === 'unity_demo_extract' || collection.organize_action === 'godot_demo_extract') ? '教学萃取 已抽进实验室' : ''
            ]);
        });
        follows.forEach((person) => {
            prepareSearch(person, [person.name, person.mid, person.sign, person.note]);
        });
        uploaders.forEach((person) => {
            prepareSearch(person, [
                person.name, person.mid, person.sign,
                (person.sources || []).join(' ')
            ]);
        });

        const els = {
            searchInput: document.getElementById('searchInput'),
            statusFilter: document.getElementById('statusFilter'),
            categoryFilter: document.getElementById('categoryFilter'),
            sourceFilter: document.getElementById('sourceFilter'),
            listFilter: document.getElementById('listFilter'),
            organizeFilter: document.getElementById('organizeFilter'),
            sortFilter: document.getElementById('sortFilter'),
            booksGrid: document.getElementById('booksGrid'),
            resultSummary: document.getElementById('resultSummary'),
            emptyState: document.getElementById('emptyState'),
            pagination: document.getElementById('pagination'),
            paginationInfo: document.getElementById('paginationInfo'),
            paginationControls: document.getElementById('paginationControls'),
            tabBar: document.getElementById('tabBar'),
            quickFilters: Array.from(document.querySelectorAll('#quickFilters .filter-pill')),
            manageStatus: document.getElementById('manageStatus'),
            newListInput: document.getElementById('newListInput'),
            createListButton: document.getElementById('createListButton'),
            exportButton: document.getElementById('exportButton'),
            importInput: document.getElementById('importInput'),
            resetButton: document.getElementById('resetButton')
        };

        let currentTab = 'owned';
        let quickMode = 'all';
        let currentPage = 1;
        const pageSize = 24;
        let state = loadState();

        function defaultState() {
            return { version: 1, statuses: {}, tags: {}, notes: {}, lists: {}, updatedAt: '' };
        }

        function loadState() {
            try {
                const raw = localStorage.getItem(bilibiliStorageName);
                if (!raw) return defaultState();
                const parsed = JSON.parse(raw);
                return {
                    version: 1,
                    statuses: parsed.statuses && typeof parsed.statuses === 'object' ? parsed.statuses : {},
                    tags: parsed.tags && typeof parsed.tags === 'object' ? parsed.tags : {},
                    notes: parsed.notes && typeof parsed.notes === 'object' ? parsed.notes : {},
                    lists: parsed.lists && typeof parsed.lists === 'object' ? parsed.lists : {},
                    updatedAt: parsed.updatedAt || ''
                };
            } catch (error) {
                console.warn('无法读取本地收藏管理数据，已回退为空状态。', error);
                return defaultState();
            }
        }

        function saveState() {
            state.updatedAt = new Date().toISOString();
            localStorage.setItem(bilibiliStorageName, JSON.stringify(state));
            refreshManageStatus();
            populateListFilter();
        }

        function escapeHtml(value) {
            return String(value || '')
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
        }

        function itemStatus(id) {
            return state.statuses[id] || '';
        }

        function itemTags(id) {
            return Array.isArray(state.tags[id]) ? state.tags[id] : [];
        }

        function itemNote(id) {
            return state.notes[id] || '';
        }

        function listNames() {
            return Object.keys(state.lists).sort();
        }

        function inList(listName, id) {
            return (state.lists[listName] || []).includes(id);
        }

        function refreshManageStatus() {
            const marked = Object.values(state.statuses).filter(Boolean).length;
            const tagged = Object.values(state.tags).filter((tags) => tags && tags.length).length;
            const notes = Object.values(state.notes).filter(Boolean).length;
            const lists = listNames().length;
            const updated = state.updatedAt
                ? new Date(state.updatedAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' }) + '（Asia/Shanghai）'
                : '尚未改动';
            els.manageStatus.textContent = `本地状态 ${marked} 条，标签 ${tagged} 条，备注 ${notes} 条，自定义分组 ${lists} 个。最近更新：${updated}。这些数据只存在于本浏览器，不会改 B 站账号。`;
        }

        function populateListFilter() {
            const current = els.listFilter.value || 'all';
            const names = listNames();
            els.listFilter.innerHTML = '<option value="all">全部分组</option>' +
                names.map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('');
            els.listFilter.value = names.includes(current) ? current : 'all';
        }

        function populateCategories() {
            const values = new Set();
            if (currentTab === 'owned') {
                ownedVideos.forEach((video) => { if (video.category) values.add(video.category); });
            } else if (currentTab === 'collections') {
                collections.forEach((collection) => { if (collection.category) values.add(collection.category); });
            }
            const current = els.categoryFilter.value || 'all';
            const sorted = Array.from(values).sort();
            els.categoryFilter.innerHTML = '<option value="all">全部分类</option>' +
                sorted.map((value) => `<option value="${escapeHtml(value)}">${escapeHtml(value)}</option>`).join('');
            els.categoryFilter.value = sorted.includes(current) ? current : 'all';
            const hide = currentTab === 'follows' || currentTab === 'uploaders';
            els.categoryFilter.hidden = hide;
            if (els.organizeFilter) {
                els.organizeFilter.hidden = currentTab !== 'collections';
                if (currentTab !== 'collections') els.organizeFilter.value = 'all';
            }
            els.sourceFilter.hidden = currentTab !== 'uploaders';
        }

        function currentItems() {
            if (currentTab === 'owned') return ownedVideos;
            if (currentTab === 'collections') return collections;
            if (currentTab === 'follows') return follows;
            return uploaders;
        }

        function matchesQuick(item) {
            if (quickMode === 'all') return true;
            if (quickMode === 'later') return itemStatus(item.id) === 'later';
            if (quickMode === 'watching') return itemStatus(item.id) === 'watching';
            if (quickMode === 'watched') return itemStatus(item.id) === 'watched';
            if (quickMode === 'unmarked') return !itemStatus(item.id);
            if (currentTab === 'owned') {
                if (quickMode === 'tech') return /编程|渲染|引擎|图形|算法|优化|同步|服务器|协议|Unity|Shader|C\+\+|C#/i.test(`${item.category} ${item.title}`);
                if (quickMode === 'nontech') return !/编程|渲染|引擎|图形|算法|优化|同步|服务器|协议|Unity|Shader|C\+\+|C#/i.test(`${item.category} ${item.title}`);
            }
            if (currentTab === 'collections') {
                if (quickMode === 'complete') return item.listing === 'complete';
                if (quickMode === 'partial') return item.listing === 'partial';
                if (quickMode === 'metadata') return item.listing === 'metadata_only';
                if (quickMode === 'tech') return item.is_tech;
                if (quickMode === 'nontech') return !item.is_tech;
                if (quickMode === 'already_in_lab') return item.organize_action === 'already_in_lab' || item.unsubscribed;
                if (quickMode === 'unity_demo_extract') return item.organize_action === 'unity_demo_extract' || item.organize_action === 'godot_demo_extract';
                if (quickMode === 'html_catalog') return item.organize_action === 'html_catalog';
                if (quickMode === 'fundamentals') return item.organize_group === 'fundamentals' || item.organize_action === 'html_fundamentals';
                if (quickMode === 'talks') return item.organize_group === 'talks' || item.organize_action === 'html_news_or_talks';
                if (quickMode === 'needs_syllabus') return !!item.needs_official_syllabus || !!item.syllabus_incomplete;
                if (quickMode === 'keep_non_game') return item.organize_action === 'keep_non_game';
                if (quickMode === 'later') return itemStatus(item.id) === 'later';
                if (quickMode === 'watched') return itemStatus(item.id) === 'watched';
                if (quickMode === 'unmarked') return !itemStatus(item.id);
            }
            if (currentTab === 'follows' || currentTab === 'uploaders') {
                if (quickMode === 'gamedev') return item.likely_gamedev_or_programming || (item.from_subscribed_collections && item.followed);
                if (quickMode === 'followed') return item.followed;
                if (quickMode === 'from_fav') return item.from_owned_favorites;
                if (quickMode === 'from_collection') return item.from_subscribed_collections;
                if (quickMode === 'unfollowed_source') return !item.followed && (item.from_owned_favorites || item.from_subscribed_collections);
            }
            return true;
        }

        function getFilteredItems() {
            const query = els.searchInput.value.trim().toLowerCase();
            const status = els.statusFilter.value;
            const category = els.categoryFilter.value;
            const source = els.sourceFilter.value;
            const listName = els.listFilter.value;
            const sort = els.sortFilter.value;
            let items = currentItems().filter((item) => {
                if (query && !(item._search || '').includes(query)) return false;
                if (status !== 'all' && itemStatus(item.id) !== status) return false;
                if (!els.categoryFilter.hidden && category !== 'all' && item.category !== category) return false;
                if (els.organizeFilter && !els.organizeFilter.hidden && els.organizeFilter.value !== 'all') {
                    const org = els.organizeFilter.value;
                    if (org === 'already_in_lab' && item.organize_action !== 'already_in_lab' && !item.unsubscribed) return false;
                    if (org === 'unity_demo_extract' && item.organize_action !== 'unity_demo_extract' && item.organize_action !== 'godot_demo_extract') return false;
                    if (org === 'html_catalog' && item.organize_action !== 'html_catalog') return false;
                    if (org === 'fundamentals' && item.organize_group !== 'fundamentals' && item.organize_action !== 'html_fundamentals') return false;
                    if (org === 'talks' && item.organize_group !== 'talks' && item.organize_action !== 'html_news_or_talks') return false;
                    if (org === 'needs_syllabus' && !item.needs_official_syllabus && !item.syllabus_incomplete) return false;
                    if (org === 'keep_non_game' && item.organize_action !== 'keep_non_game') return false;
                }
                if (currentTab === 'uploaders' && source !== 'all') {
                    if (source === 'follow' && !item.followed) return false;
                    if (source === 'owned_favorite' && !item.from_owned_favorites) return false;
                    if (source === 'subscribed_collection' && !item.from_subscribed_collections) return false;
                    if (source === 'not_followed' && item.followed) return false;
                }
                if (listName !== 'all' && !inList(listName, item.id)) return false;
                if (!matchesQuick(item)) return false;
                return true;
            });

            const statusRank = { watching: 0, later: 1, '': 2, watched: 3, archived: 4 };
            items = items.slice().sort((a, b) => {
                if (sort === 'title') {
                    return String(a.title || a.name || '').localeCompare(String(b.title || b.name || ''), 'zh');
                }
                if (sort === 'uploader') {
                    return String(a.uploader || a.creator || a.name || '').localeCompare(String(b.uploader || b.creator || b.name || ''), 'zh');
                }
                if (sort === 'status') {
                    return (statusRank[itemStatus(a.id)] ?? 9) - (statusRank[itemStatus(b.id)] ?? 9);
                }
                if (sort === 'count') {
                    const av = Number(a.stated_count || a.listed_count || a.owned_favorite_videos || a.subscribed_collections || 0);
                    const bv = Number(b.stated_count || b.listed_count || b.owned_favorite_videos || b.subscribed_collections || 0);
                    return bv - av;
                }
                return 0;
            });
            return items;
        }

        function monogram(text) {
            const value = String(text || '').trim();
            return escapeHtml(value ? value.slice(0, 2) : 'B站');
        }

        function externalLink(url, label, missingLabel) {
            if (!url) {
                return `<span class="book-link is-disabled">${escapeHtml(missingLabel || '链接缺失')}</span>`;
            }
            return `<a class="book-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`;
        }

        function statusBadge(id) {
            const status = itemStatus(id);
            if (!status) return '';
            return `<span class="badge status-${escapeHtml(status)}">${escapeHtml(STATUS_LABELS[status] || status)}</span>`;
        }

        function localForm(id) {
            const status = itemStatus(id);
            const tags = itemTags(id).join(', ');
            const note = itemNote(id);
            const listOptions = ['<option value="">加入自定义分组</option>']
                .concat(listNames().map((name) => {
                    const selected = inList(name, id) ? ' selected' : '';
                    return `<option value="${escapeHtml(name)}"${selected}>${escapeHtml(name)}</option>`;
                }))
                .join('');
            const statusOptions = Object.entries(STATUS_LABELS).map(([value, label]) => {
                const selected = status === value ? ' selected' : '';
                return `<option value="${escapeHtml(value)}"${selected}>${escapeHtml(label)}</option>`;
            }).join('');
            const form = `
                <div class="local-form" data-id="${escapeHtml(id)}">
                    <div class="local-form-row">
                        <span>状态</span>
                        <select class="control js-status" aria-label="观看状态">${statusOptions}</select>
                    </div>
                    <div class="local-form-row">
                        <span>标签</span>
                        <input class="control js-tags" aria-label="标签" type="text" value="${escapeHtml(tags)}" placeholder="逗号分隔，例如：启蒙, 渲染">
                    </div>
                    <div class="local-form-row">
                        <span>分组</span>
                        <select class="control js-list" aria-label="自定义分组">${listOptions}</select>
                    </div>
                    <div class="local-form-row">
                        <span>备注</span>
                        <textarea class="control js-note" aria-label="本地备注" placeholder="只保存在本机浏览器">${escapeHtml(note)}</textarea>
                    </div>
                </div>
            `;
            return publicShelf
                ? `<details class="local-block"><summary>管理状态、标签与备注</summary>${form}</details>`
                : form;
        }

        function renderOwnedCard(video) {
            const upLink = video.uploader_space
                ? `<a href="${escapeHtml(video.uploader_space)}" target="_blank" rel="noopener noreferrer">${escapeHtml(video.uploader || video.uploader_mid)}</a>`
                : escapeHtml(video.uploader || 'UP mid 缺失');
            const midLine = video.uploader_mid ? `mid ${video.uploader_mid}` : '未记录 mid';
            return `
                <article class="book-card is-video">
                    <div class="book-cover"><div class="cover-caption"><span>${monogram(video.uploader || video.title)}</span><small>${escapeHtml(video.bvid || '无 BV')}</small></div></div>
                    <div class="book-badges">
                        <span class="badge kind-owned">${publicShelf ? escapeHtml(video.bvid || '收藏视频') : '自有收藏'}</span>
                        ${statusBadge(video.id)}
                    </div>
                    <div class="book-body">
                        <h3 class="book-title">${video.url ? `<a href="${escapeHtml(video.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(video.title)}</a>` : escapeHtml(video.title || '无标题')}</h3>
                        <div class="book-author">${upLink} · ${escapeHtml(midLine)}</div>
                        <div class="book-meta">
                            <div class="meta-block"><strong>时长</strong><span>${escapeHtml(video.duration || '—')}</span></div>
                            <div class="meta-block"><strong>收藏于</strong><span>${escapeHtml(video.fav_date || '未显示年份')}</span></div>
                            <div class="meta-block"><strong>收藏夹</strong><span>${escapeHtml(video.folder_name || '—')}</span></div>
                        </div>
                        <div class="book-footer">
                            <span class="book-category">${escapeHtml(video.category || '未分类')}</span>
                            <span>
                                ${externalLink(video.url, '打开视频', '无视频链接')}
                                ${externalLink(video.uploader_space, 'UP 主页', '无 UP 链接')}
                                ${externalLink(video.folder_url, '收藏夹', '无收藏夹链接')}
                            </span>
                        </div>
                        ${localForm(video.id)}
                    </div>
                </article>
            `;
        }

        function organizeBadge(collection) {
            const label = collection.organize_status_label;
            if (!label) return '';
            const group = collection.organize_group || collection.organize_action || 'catalog';
            return `<span class="badge organize-${escapeHtml(group)}">${escapeHtml(label)}</span>`;
        }

        function listingLabel(collection) {
            if (collection.listing === 'complete') return `完整课表 ${collection.listed_count}/${collection.stated_count ?? collection.listed_count}`;
            if (collection.listing === 'partial') {
                const titles = collection.verified_title_count ?? (collection.videos || []).filter((v) => v.title).length;
                return `部分课表 ${titles || collection.listed_count}/${collection.stated_count ?? '?'}`;
            }
            if (collection.syllabus_status === 'mega_not_enumerated') return `合集级目录（标称 ${collection.stated_count ?? 0}，不逐条列出）`;
            return `仅合集级元数据（标称 ${collection.stated_count ?? 0}）`;
        }

        function episodeTitle(video, index) {
            if (video.title) return video.title;
            const n = video.index || index + 1;
            return `第 ${n} 集（标题未核到）`;
        }

        function renderCollectionCard(collection) {
            const upLink = collection.creator_space
                ? `<a href="${escapeHtml(collection.creator_space)}" target="_blank" rel="noopener noreferrer">${escapeHtml(collection.creator || collection.creator_mid)}</a>`
                : escapeHtml(collection.creator || 'UP mid 缺失');
            const officialLabel = collection.official_url_confirmed ? '官方合集（已确认）' : '官方合集（猜测链接）';
            const videos = collection.videos || [];
            const missingTitles = videos.filter((video) => !video.title).length;
            let nested;
            if (videos.length) {
                const summary = collection.listing === 'complete'
                    ? `已核对完整课表 ${videos.length} 条`
                    : `已列出分集 ${videos.length} 条${missingTitles ? `，其中 ${missingTitles} 条标题未核到` : ''}，不是全部标称集数`;
                nested = `
                <details class="nested-wrap"${!publicShelf && videos.length <= 8 ? ' open' : ''}>
                    <summary>${escapeHtml(summary)}${publicShelf ? '' : '。点击展开或收起；有 BV 的条目可跳转视频'}</summary>
                    <div class="nested-videos">
                    ${videos.map((video, index) => `
                        <div class="nested-video${video.title ? '' : ' is-missing-title'}">
                            <div>
                                ${video.url ? `<a href="${escapeHtml(video.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(episodeTitle(video, index))}</a>` : escapeHtml(episodeTitle(video, index))}
                                ${video.uploader_space ? ` · <a href="${escapeHtml(video.uploader_space)}" target="_blank" rel="noopener noreferrer">${escapeHtml(video.uploader || 'UP 主页')}</a>` : ''}
                            </div>
                            <span>${escapeHtml(video.duration || video.bvid || '')}</span>
                        </div>
                    `).join('')}
                    </div>
                </details>
            `;
            } else if (collection.syllabus_status === 'mega_not_enumerated') {
                nested = `<p class="book-description">这是超长杂集或资讯库，只做合集级目录和内容说明，不假装已经列出全部 ${escapeHtml(collection.stated_count ?? '')} 集。</p>`;
            } else {
                nested = `<p class="book-description">此合集尚未列出分集。${escapeHtml(collection.syllabus_note || '请通过官方合集页或 UP 主页在 B 站查看。不编造未核到的标题。')}</p>`;
            }
            return `
                <article class="book-card is-collection">
                    <div class="book-cover"><div class="cover-caption"><span>${monogram(collection.creator || collection.title)}</span><small>${escapeHtml(collection.fid_or_sid || '合集')}</small></div></div>
                    <div class="book-badges">
                        <span class="badge kind-collection">订阅合集</span>
                        ${organizeBadge(collection)}
                        ${collection.unsubscribed ? '<span class="badge status-unsubscribed">已取消订阅</span>' : ''}
                        ${collection.needs_official_syllabus ? '<span class="badge status-syllabus">待官方课表</span>' : ''}
                        ${collection.syllabus_incomplete && collection.syllabus_status !== 'mega_not_enumerated' ? '<span class="badge status-syllabus">课表不完整</span>' : ''}
                        ${collection.syllabus_status === 'complete' ? '<span class="badge listing-complete">课表已核对</span>' : ''}
                        <span class="badge listing-${escapeHtml(collection.listing)}">${escapeHtml(listingLabel(collection))}</span>
                        ${collection.is_tech ? '<span class="badge">技术</span>' : '<span class="badge">非技术</span>'}
                        ${statusBadge(collection.id)}
                    </div>
                    <div class="book-body">
                        <h3 class="book-title">${escapeHtml(collection.title)}</h3>
                        <div class="book-author">${upLink} · mid ${escapeHtml(collection.creator_mid || '缺失')}</div>
                        <div class="book-meta">
                            <div class="meta-block"><strong>标称集数</strong><span>${escapeHtml(collection.stated_count ?? '—')}</span></div>
                            <div class="meta-block"><strong>已列出</strong><span>${escapeHtml(collection.listed_count)}</span></div>
                            <div class="meta-block"><strong>整理状态</strong><span>${escapeHtml(collection.organize_status_label || '未标记')}</span></div>
                            <div class="meta-block"><strong>播放</strong><span>${escapeHtml(collection.plays || '—')}</span></div>
                        </div>
                        ${collection.lab_name ? `<p class="lab-line">${(collection.organize_action === 'unity_demo_extract' || collection.organize_action === 'godot_demo_extract') ? '本轮教学萃取进入' : '已进入'} ${escapeHtml(collection.lab_name)}${collection.lab_path ? ` · <code>${escapeHtml(collection.lab_path)}</code>` : ''}。用 2022.3.60f1 打开该子目录，不要打开 UnityLabs 根目录。${collection.organize_action === 'unity_demo_extract' ? ' 合集仍保持订阅。' : ''}${collection.demo_ids && collection.demo_ids.length ? ' 演示：' + escapeHtml(collection.demo_ids.join('、')) + '。' : ''}</p>` : ''}
                        ${collection.suggested_lab && !collection.lab_name ? `<p class="lab-line">候选实验室：${escapeHtml(collection.suggested_lab)}。</p>` : ''}
                        ${collection.official_intro ? `<p class="official-intro"><strong>官方简介</strong> ${escapeHtml(collection.official_intro)}</p>` : ''}
                        ${collection.content_analysis ? `<p class="content-analysis">${escapeHtml(collection.content_analysis)}</p>` : (collection.organize_reason ? `<p class="book-description">${escapeHtml(collection.organize_reason)}</p>` : '')}
                        ${collection.syllabus_note ? `<p class="syllabus-note">课表说明：${escapeHtml(collection.syllabus_note)}</p>` : ''}
                        ${collection.skipped_for_demo && collection.skipped_for_demo.length ? `<p class="syllabus-note">未做成 Demo 的讲次：${escapeHtml(collection.skipped_for_demo.join('；'))}</p>` : ''}
                        ${collection.fid_collision_note ? `<p class="warn-line">${escapeHtml(collection.fid_collision_note)}</p>` : ''}
                        ${nested}
                        <div class="book-footer">
                            <span class="book-category">${escapeHtml(collection.category || '未分类')}</span>
                            <span>
                                ${externalLink(collection.favlist_url, '我的订阅页', '无订阅页')}
                                ${externalLink(collection.official_url, officialLabel, '无官方链接')}
                                ${externalLink(collection.creator_space, 'UP 主页', '无 UP 链接')}
                                ${collection.lab_repo_url ? externalLink(collection.lab_repo_url, '实验室目录') : ''}
                            </span>
                        </div>
                        ${localForm(collection.id)}
                    </div>
                </article>
            `;
        }

        function renderUploaderCard(person, kind) {
            const sourceBadges = [];
            if (person.followed || kind === 'follow') sourceBadges.push('<span class="badge kind-follow">关注列表</span>');
            if (person.from_owned_favorites) sourceBadges.push('<span class="badge kind-owned">来自自有收藏</span>');
            if (person.from_subscribed_collections) sourceBadges.push('<span class="badge kind-collection">来自订阅合集</span>');
            if (person.likely_gamedev_or_programming) sourceBadges.push('<span class="badge">游戏开发/编程</span>');
            const midLine = person.mid ? `mid ${person.mid}` : '未记录 mid';
            const extraMeta = kind === 'uploader' ? `
                <div class="book-meta">
                    <div class="meta-block"><strong>收藏视频</strong><span>${escapeHtml(person.owned_favorite_videos || 0)}</span></div>
                    <div class="meta-block"><strong>订阅合集</strong><span>${escapeHtml(person.subscribed_collections || 0)}</span></div>
                </div>
            ` : '';
            return `
                <article class="book-card is-uploader">
                    <div class="book-cover"><div class="cover-caption"><span>${monogram(person.name)}</span><small>UP</small></div></div>
                    <div class="book-badges">
                        ${sourceBadges.join('')}
                        ${statusBadge(person.id)}
                    </div>
                    <div class="book-body">
                        <h3 class="book-title">${person.space_url ? `<a href="${escapeHtml(person.space_url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(person.name || person.mid)}</a>` : escapeHtml(person.name || '未命名 UP')}</h3>
                        <div class="book-author">${escapeHtml(midLine)}</div>
                        <p class="book-description">${escapeHtml(person.sign || person.note || '关注列表未显示更多资料。在 B 站空间页关注或取关。')}</p>
                        ${extraMeta}
                        <div class="book-footer">
                            <span class="book-category">${escapeHtml(person.followed ? '已在关注列表' : '未出现在关注列表')}</span>
                            <span>${externalLink(person.space_url, '打开 UP 主页', '无 UP 链接')}</span>
                        </div>
                        ${localForm(person.id)}
                    </div>
                </article>
            `;
        }

        function renderCard(item) {
            if (currentTab === 'owned') return renderOwnedCard(item);
            if (currentTab === 'collections') return renderCollectionCard(item);
            return renderUploaderCard(item, currentTab === 'follows' ? 'follow' : 'uploader');
        }

        function renderPagination(total, pageCount) {
            if (pageCount <= 1) {
                els.pagination.hidden = true;
                return;
            }
            els.pagination.hidden = false;
            els.paginationInfo.textContent = `第 ${currentPage} / ${pageCount} 页，共 ${total} 条`;
            const buttons = [];
            const addBtn = (page, label, disabled) => {
                buttons.push(`<button class="page-btn${page === currentPage ? ' is-active' : ''}" type="button" data-page="${page}" ${disabled ? 'disabled' : ''}>${label}</button>`);
            };
            addBtn(Math.max(1, currentPage - 1), '上一页', currentPage === 1);
            const start = Math.max(1, currentPage - 2);
            const end = Math.min(pageCount, start + 4);
            for (let page = start; page <= end; page += 1) addBtn(page, String(page), false);
            addBtn(Math.min(pageCount, currentPage + 1), '下一页', currentPage === pageCount);
            els.paginationControls.innerHTML = buttons.join('');
        }

        function tabLabel(tab) {
            return {
                owned: '自有收藏',
                collections: '订阅合集',
                follows: '关注的 UP',
                uploaders: 'UP 目录'
            }[tab] || tab;
        }

        function renderItems(items) {
            const total = items.length;
            const pageCount = Math.max(1, Math.ceil(total / pageSize));
            if (currentPage > pageCount) currentPage = pageCount;
            const start = (currentPage - 1) * pageSize;
            const pageItems = items.slice(start, start + pageSize);
            // 同页改标记或分组后，继续编辑的条目保持展开。
            const editing = Array.from(els.booksGrid.querySelectorAll('.local-block[open] .local-form'), form => form.dataset.id);
            els.booksGrid.innerHTML = pageItems.map(renderCard).join('');
            for (const form of els.booksGrid.querySelectorAll('.local-block .local-form')) {
                if (editing.includes(form.dataset.id)) form.closest('details').open = true;
            }
            els.emptyState.hidden = total > 0;
            els.resultSummary.textContent = total
                ? `「${tabLabel(currentTab)}」筛选后 ${total} 条，正在显示第 ${start + 1}–${start + pageItems.length} 条。`
                : `「${tabLabel(currentTab)}」没有匹配结果。试试放宽关键词、状态或分组。`;
            renderPagination(total, pageCount);
        }

        function applyFilters(resetPage) {
            if (resetPage) currentPage = 1;
            renderItems(getFilteredItems());
        }

        function bindCardEvents(event) {
            const form = event.target.closest('.local-form');
            if (!form) return;
            const id = form.dataset.id;
            if (!id) return;
            if (event.target.classList.contains('js-status')) {
                const value = event.target.value;
                if (value) state.statuses[id] = value;
                else delete state.statuses[id];
                saveState();
                applyFilters(false);
            }
            if (event.target.classList.contains('js-list')) {
                const name = event.target.value;
                if (!name) return;
                const list = new Set(state.lists[name] || []);
                if (list.has(id)) list.delete(id);
                else list.add(id);
                state.lists[name] = Array.from(list);
                if (!state.lists[name].length) delete state.lists[name];
                saveState();
                applyFilters(false);
            }
        }

        function bindCardBlur(event) {
            const form = event.target.closest('.local-form');
            if (!form) return;
            const id = form.dataset.id;
            if (event.target.classList.contains('js-tags')) {
                const tags = event.target.value.split(/[,，]/).map((item) => item.trim()).filter(Boolean);
                if (tags.length) state.tags[id] = Array.from(new Set(tags));
                else delete state.tags[id];
                saveState();
            }
            if (event.target.classList.contains('js-note')) {
                const note = event.target.value.trim();
                if (note) state.notes[id] = note;
                else delete state.notes[id];
                saveState();
            }
        }

        function setTab(tab) {
            currentTab = tab;
            Array.from(els.tabBar.querySelectorAll('.tab-btn')).forEach((button) => {
                button.classList.toggle('is-active', button.dataset.tab === tab);
            });
            const pillSets = {
                owned: [
                    ['all', '全部视频'],
                    ['tech', '技术向'],
                    ['nontech', '非技术'],
                    ['unmarked', '未标记'],
                    ['later', '待看'],
                    ['watching', '在看'],
                    ['watched', '已看']
                ],
                collections: [
                    ['all', '全部合集'],
                    ['already_in_lab', '已进实验室（已取消订阅）'],
                    ['unity_demo_extract', '本轮教学萃取（仍订阅）'],
                    ['html_catalog', '游戏/引擎档案'],
                    ['fundamentals', '相关基础'],
                    ['talks', '资讯/访谈'],
                    ['needs_syllabus', '课表不完整'],
                    ['keep_non_game', '非游戏保留'],
                    ['complete', '完整课表'],
                    ['partial', '部分列出'],
                    ['metadata', '仅元数据']
                ],
                follows: [
                    ['all', '全部关注'],
                    ['gamedev', '游戏开发/编程'],
                    ['later', '待看标记']
                ],
                uploaders: [
                    ['all', '全部 UP'],
                    ['followed', '已关注'],
                    ['from_fav', '来自收藏'],
                    ['from_collection', '来自订阅合集'],
                    ['unfollowed_source', '未关注但出现在收藏/合集']
                ]
            };
            const pills = pillSets[tab];
            const container = document.getElementById('quickFilters');
            container.innerHTML = pills.map(([mode, label], index) => (
                `<button class="filter-pill${index === 0 ? ' is-active' : ''}" type="button" data-mode="${mode}">${label}</button>`
            )).join('');
            els.quickFilters = Array.from(container.querySelectorAll('.filter-pill'));
            els.quickFilters.forEach((button) => {
                button.addEventListener('click', () => {
                    quickMode = button.dataset.mode;
                    els.quickFilters.forEach((item) => item.classList.toggle('is-active', item === button));
                    applyFilters(true);
                });
            });
            quickMode = 'all';
            populateCategories();
            applyFilters(true);
        }

        els.tabBar.addEventListener('click', (event) => {
            const button = event.target.closest('.tab-btn');
            if (button) setTab(button.dataset.tab);
        });
        els.booksGrid.addEventListener('change', bindCardEvents);
        els.booksGrid.addEventListener('blur', bindCardBlur, true);
        els.paginationControls.addEventListener('click', (event) => {
            const button = event.target.closest('[data-page]');
            if (!button) return;
            currentPage = Number(button.dataset.page);
            applyFilters(false);
            document.getElementById('library-browser').scrollIntoView({ behavior: 'smooth', block: 'start' });
        });

        let searchDebounceTimer = null;
        els.searchInput.addEventListener('input', () => {
            window.clearTimeout(searchDebounceTimer);
            searchDebounceTimer = window.setTimeout(() => applyFilters(true), 120);
        });
        [els.statusFilter, els.categoryFilter, els.organizeFilter, els.sourceFilter, els.listFilter, els.sortFilter].forEach((element) => {
            if (element) element.addEventListener('change', () => applyFilters(true));
        });

        els.createListButton.addEventListener('click', () => {
            const name = (els.newListInput.value || '').trim();
            if (!name) return;
            if (!state.lists[name]) state.lists[name] = [];
            els.newListInput.value = '';
            saveState();
            applyFilters(false);
        });
        els.exportButton.addEventListener('click', () => {
            const payload = JSON.stringify(state, null, 2);
            const blob = new Blob([payload], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = 'bilibili-favorites-local-state.json';
            link.click();
            URL.revokeObjectURL(url);
        });
        els.importInput.addEventListener('change', async (event) => {
            const file = event.target.files && event.target.files[0];
            event.target.value = '';
            if (!file) return;
            try {
                const parsed = JSON.parse(await file.text());
                state = {
                    version: 1,
                    statuses: parsed.statuses || {},
                    tags: parsed.tags || {},
                    notes: parsed.notes || {},
                    lists: parsed.lists || {},
                    updatedAt: parsed.updatedAt || new Date().toISOString()
                };
                saveState();
                applyFilters(true);
            } catch (error) {
                alert('导入失败：文件不是可用的本地管理 JSON。');
            }
        });
        els.resetButton.addEventListener('click', () => {
            if (!confirm('确定清空本浏览器里的 B 站收藏管理数据？这不会改 B 站账号。')) return;
            state = defaultState();
            localStorage.removeItem(bilibiliStorageName);
            refreshManageStatus();
            populateListFilter();
            applyFilters(true);
        });

        refreshManageStatus();
        populateListFilter();
        setTab('owned');
