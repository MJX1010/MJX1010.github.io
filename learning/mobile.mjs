import { randomBytes, timingSafeEqual } from "node:crypto"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { isIPv4 } from "node:net"
import { join } from "node:path"
import QRCode from "qrcode"

export const phonePort = 8788

export function isHomeAddress(value) {
  if (!isIPv4(value)) return false
  const [a, b] = value.split(".").map(Number)
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
}

function newSecret() {
  return randomBytes(32).toString("base64url")
}

function matches(candidate, expected) {
  if (typeof candidate !== "string" || !/^[a-zA-Z0-9_-]{43}$/.test(candidate)) return false
  return timingSafeEqual(Buffer.from(candidate), Buffer.from(expected))
}

// 邀请凭据和浏览器凭据只放在家庭主机的数据卷。换地址或重建容器时沿用。
export async function preparePhone(address, dataDirectory) {
  if (!address) return null
  if (!isHomeAddress(address)) throw new Error("手机入口需要家庭局域网的 IPv4 地址")
  const keyFile = join(dataDirectory, "phone-access.json")
  if (!existsSync(keyFile)) {
    const credentials = { invitation: newSecret(), session: newSecret() }
    writeFileSync(keyFile, JSON.stringify(credentials), { flag: "wx", mode: 0o600 })
  }
  const { invitation, session } = JSON.parse(readFileSync(keyFile, "utf8"))
  if (!matches(invitation, invitation) || !matches(session, session)) {
    throw new Error("家庭访问凭据文件损坏，请从家庭备份恢复")
  }
  const host = address + ":" + phonePort
  // 把扫码凭据放在片段中，避免进入首个请求的 URL 和访问日志。
  const qr = await QRCode.toBuffer("http://" + host + "/join#" + invitation, {
    type: "png",
    margin: 4,
    scale: 12,
    errorCorrectionLevel: "Q",
  })
  writeFileSync(join(dataDirectory, "family-qr.png"), qr, { mode: 0o600 })
  return {
    host,
    qr,
    paired(cookie = "") {
      const entry = cookie
        .split(";")
        .map((value) => value.trim())
        .find((value) => value.startsWith("zhiya_home="))
      return matches(entry?.slice("zhiya_home=".length), session)
    },
    pair(code) {
      return matches(code, invitation)
        ? "zhiya_home=" + session + "; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000"
        : null
    },
  }
}

export function phoneMessage(res, status, text) {
  res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" })
  res.end(text)
}
