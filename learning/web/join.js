async function pairPhone() {
  const invitation = location.hash.slice(1)
  history.replaceState(null, "", location.pathname)
  try {
    const result = await fetch("/api/join", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Zhiya": "1" },
      body: JSON.stringify({ invitation }),
      cache: "no-store",
    })
    if (result.ok) {
      location.replace("/")
      return
    }
    document.body.textContent = "请重新扫描家里电脑或 NAS 上最新的知芽二维码。"
  } catch {
    document.body.textContent = "连接中断。请确认已连接家庭 Wi-Fi，再重新扫码。"
  }
}
pairPhone()
