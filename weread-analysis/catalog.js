const LIBRARY_BOOKS = JSON.parse(document.getElementById('libraryData').textContent);
const CATEGORY_OPTIONS = JSON.parse(document.getElementById('categoryOptionsData').textContent);
const YEAR_OPTIONS = JSON.parse(document.getElementById('yearOptionsData').textContent);

// 搜索词只在初始化时拼接一次，避免每次按键都对 3800+ 条记录重复组装字符串。
LIBRARY_BOOKS.forEach((book) => {
    book._search = [book.title, book.author, book.publisher, book.category, book.intro]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
});

const statusFilter = document.getElementById('statusFilter');
const categoryFilter = document.getElementById('categoryFilter');
const yearFilter = document.getElementById('yearFilter');
const sortFilter = document.getElementById('sortFilter');
const searchInput = document.getElementById('searchInput');
const booksGrid = document.getElementById('booksGrid');

const resultSummary = document.getElementById('resultSummary');
const emptyState = document.getElementById('emptyState');
const quickFilters = Array.from(document.querySelectorAll('.filter-pill'));
const pagination = document.getElementById('pagination');
const paginationInfo = document.getElementById('paginationInfo');
const paginationControls = document.getElementById('paginationControls');

const publicShelf = document.body.dataset.shelf === 'weread';
let quickMode = 'all';
let currentPage = 1;
const pageSize = 24;

function truncate(text, limit) {
    const value = String(text || '').trim();
    if (!value) return '暂无简介';
    return value.length > limit ? value.slice(0, limit) + '…' : value;
}

function escapeHtml(value) {
    return String(value || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function populateOptions(select, values) {
    values.forEach((value) => {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = value;
        select.appendChild(option);
    });
}

function matchesQuickMode(book) {
    switch (quickMode) {
        case 'high_rating':
            return book.rating >= 80 && book.ratingCount >= 20;
        case 'unread_gems':
            return book.status === 'unread' && book.rating >= 75 && book.ratingCount >= 10;
        case 'recent':
            return book.publishYear >= 2023;
        case 'articles':
            return book.sourceType === 'article';
        default:
            return true;
    }
}

function getFilteredBooks() {
    const keyword = searchInput.value.trim().toLowerCase();
    const status = statusFilter.value;
    const category = categoryFilter.value;
    const year = yearFilter.value;
    const sortBy = sortFilter.value;

    let books = LIBRARY_BOOKS.filter((book) => {
        if (!matchesQuickMode(book)) return false;
        if (status === 'article' && book.sourceType !== 'article') return false;
        if (status !== 'all' && status !== 'article' && book.status !== status) return false;
        if (category !== 'all' && book.category !== category) return false;
        if (year !== 'all' && String(book.publishYear) !== year) return false;

        if (!keyword) return true;

        return book._search.includes(keyword);
    });

    books.sort((a, b) => {
        if (sortBy === 'recent') {
            return (b.publishYear || 0) - (a.publishYear || 0) || b.sortScore - a.sortScore;
        }
        if (sortBy === 'rating') {
            return (b.rating || 0) - (a.rating || 0) || (b.ratingCount || 0) - (a.ratingCount || 0);
        }
        if (sortBy === 'title') {
            return String(a.title || '').localeCompare(String(b.title || ''), 'zh-Hans-CN');
        }
        return (b.sortScore || 0) - (a.sortScore || 0);
    });

    return books;
}

function renderPagination(totalItems) {
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

    if (totalItems === 0 || totalPages === 1) {
        pagination.hidden = true;
        paginationControls.innerHTML = '';
        return;
    }

    pagination.hidden = false;
    paginationInfo.textContent = `第 ${currentPage} / ${totalPages} 页，每页 ${pageSize} 条`;

    const pages = [];
    const start = Math.max(1, currentPage - 2);
    const end = Math.min(totalPages, currentPage + 2);
    for (let page = start; page <= end; page += 1) {
        pages.push(page);
    }

    const buttons = [];
    buttons.push(`<button class="page-btn" type="button" data-page="${currentPage - 1}" ${currentPage === 1 ? 'disabled' : ''}>上一页</button>`);

    if (start > 1) {
        buttons.push('<button class="page-btn" type="button" data-page="1">1</button>');
        if (start > 2) {
            buttons.push('<button class="page-btn" type="button" disabled>…</button>');
        }
    }

    pages.forEach((page) => {
        buttons.push(`<button class="page-btn ${page === currentPage ? 'is-active' : ''}" type="button" data-page="${page}">${page}</button>`);
    });

    if (end < totalPages) {
        if (end < totalPages - 1) {
            buttons.push('<button class="page-btn" type="button" disabled>…</button>');
        }
        buttons.push(`<button class="page-btn" type="button" data-page="${totalPages}">${totalPages}</button>`);
    }

    buttons.push(`<button class="page-btn" type="button" data-page="${currentPage + 1}" ${currentPage === totalPages ? 'disabled' : ''}>下一页</button>`);

    paginationControls.innerHTML = buttons.join('');
    paginationControls.querySelectorAll('[data-page]').forEach((button) => {
        button.addEventListener('click', () => {
            const page = Number(button.dataset.page);
            if (!page || page === currentPage || page < 1 || page > totalPages) {
                return;
            }
            currentPage = page;
            applyFilters(false);
            const browserTop = document.getElementById('library-browser').offsetTop - 24;
            window.scrollTo({ top: browserTop, behavior: 'smooth' });
        });
    });
}

function renderBooks(books) {
    const totalItems = books.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    if (currentPage > totalPages) {
        currentPage = totalPages;
    }
    const startIndex = (currentPage - 1) * pageSize;
    const pageBooks = books.slice(startIndex, startIndex + pageSize);

    resultSummary.textContent = publicShelf
        ? `共 ${totalItems.toLocaleString('zh-CN')} 条，显示 ${totalItems ? startIndex + 1 : 0}–${startIndex+pageBooks.length} 条`
        : `当前显示第 ${currentPage} 页 ${pageBooks.length} 本，共 ${totalItems} / ${LIBRARY_BOOKS.length} 条记录`;

    if (!totalItems) {
        booksGrid.innerHTML = '';
        emptyState.hidden = false;
        pagination.hidden = true;
        return;
    }

    emptyState.hidden = true;
    renderPagination(totalItems);

    booksGrid.innerHTML = pageBooks.map((book) => {
        const statusLabelMap = {
            unread: '未开始',
            in_progress: '读过一些',
            finished: '已读完',
        };
        const statusLabel = statusLabelMap[book.status] || '未开始';
        const rightBadge = book.sourceType === 'article' ? '<span class="badge status-subscription">公众号订阅</span>' : `<span class="badge">评分 ${book.rating || '暂无'}</span>`;
        const description = truncate(book.intro, 92);
        const yearText = book.publishYear ? `${book.publishYear} 年` : '年份未知';
        const ratingText = book.rating ? `${book.rating} 分` : '暂无评分';
        const countText = book.ratingCount ? `${book.ratingCount.toLocaleString('zh-CN')} 条点评` : '评价较少';
        const cardClass = book.sourceType === 'article' ? 'book-card is-subscription' : 'book-card';
        const hasLink = Boolean(book.url);
        const isSearchLink = hasLink && book.url.indexOf('/search/books') !== -1;
        const actionLabel = !hasLink
            ? (book.sourceType === 'article' ? '公众号订阅' : '本地导入 · 无在线页')
            : (isSearchLink ? '在书城按书名搜索' : '前往微信读书');
        const titleHtml = hasLink
            ? `<a href="${escapeHtml(book.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(book.title)}</a>`
            : `<span>${escapeHtml(book.title)}</span>`;
        const footerAction = hasLink
            ? `<a class="book-link" href="${escapeHtml(book.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(actionLabel)}</a>`
            : `<span class="book-link is-disabled">${escapeHtml(actionLabel)}</span>`;
        const extraNote = book.sourceType === 'article'
            ? '<div class="subscription-note">公众号订阅仅保留记录。</div>'
            : (!hasLink ? '<div class="subscription-note">已导入书架，暂无在线详情页。</div>' : '');

        return `
            <article class="${cardClass}">
                <div class="book-cover">
                    ${publicShelf ? '' : `<img src="${escapeHtml(book.cover)}" alt="${escapeHtml(book.title)}" loading="lazy" decoding="async">`}
                    <div class="book-badges">
                        <span class="badge status-${escapeHtml(book.status)}">${escapeHtml(statusLabel)}</span>
                        ${rightBadge}
                    </div>
                </div>
                <div class="book-body">
                    <div>
                        <h3 class="book-title">${titleHtml}</h3>
                        <div class="book-author">${escapeHtml(book.author || '未知作者')}</div>
                    </div>
                    <div class="book-meta">
                        <div class="meta-block">
                            ${publicShelf ? '' : `<strong>${escapeHtml(ratingText)}</strong>`}
                            <span>${escapeHtml(countText)}</span>
                        </div>
                        <div class="meta-block">
                            <strong>${escapeHtml(yearText)}</strong>
                            <span>${escapeHtml(book.publisher || '未记录出版社')}</span>
                        </div>
                    </div>
                    <div class="book-description">
                        <span>${escapeHtml(description)}</span>
                        ${publicShelf && book.intro?.trim().length > 92
                            ? `<details class="full-intro"><summary>展开简介</summary><p>${escapeHtml(book.intro)}</p></details>`
                            : ''}
                    </div>
                    ${extraNote}
                    <div class="book-footer">
                        <div class="book-category">${escapeHtml(book.sourceType === 'article' ? '公众号订阅' : book.category)}</div>
                        ${footerAction}
                    </div>
                </div>
            </article>
        `;
    }).join('');
}

function applyFilters(resetPage = true) {
    if (resetPage) {
        currentPage = 1;
    }
    renderBooks(getFilteredBooks());
}

populateOptions(categoryFilter, CATEGORY_OPTIONS);
populateOptions(yearFilter, YEAR_OPTIONS);

let searchDebounceTimer = null;
searchInput.addEventListener('input', () => {
    window.clearTimeout(searchDebounceTimer);
    searchDebounceTimer = window.setTimeout(() => applyFilters(true), 120);
});
[statusFilter, categoryFilter, yearFilter, sortFilter].forEach((element) => {
    element.addEventListener('change', () => applyFilters(true));
});

quickFilters.forEach((button) => {
    button.addEventListener('click', () => {
        quickMode = button.dataset.mode;
        quickFilters.forEach((item) => {
            item.classList.toggle('is-active', item === button);
            item.setAttribute('aria-pressed', String(item === button));
        });
        applyFilters(true);
    });
});

applyFilters(true);
