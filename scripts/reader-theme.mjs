import { readFileSync } from "node:fs"

const palette = JSON.parse(
  readFileSync(new URL("../quartz/styles/palette.json", import.meta.url), "utf8"),
)
const variables = (colors) =>
  Object.entries(colors)
    .map(([key, value]) => "--" + key + ":" + value + ";")
    .join("")
export const themeCSS = `:root{color-scheme:light;${variables(palette.lightMode)}}
:root[saved-theme=dark]{color-scheme:dark;${variables(palette.darkMode)}}
@media(prefers-color-scheme:dark){:root:not([saved-theme]){color-scheme:dark;${variables(palette.darkMode)}}}`

// 与 Quartz 共享 theme 键，离线浏览器禁用存储时仍能在当前页切换。
export const themeInit = `(()=>{
 const root=document.documentElement
 let theme
 try {theme=localStorage.getItem("theme")}catch{}
 const system=matchMedia("(prefers-color-scheme: dark)")
 let manual=theme==="light"||theme==="dark"
 if(!manual)theme=system.matches?"dark":"light"
 root.setAttribute("saved-theme",theme)
 document.addEventListener("DOMContentLoaded",()=>{
  const button=document.querySelector("[data-reader-theme]")
  if(!button)return
  function apply(){root.setAttribute("saved-theme",theme);button.textContent=theme==="dark"?"浅色模式":"深色模式"}
  apply()
  system.addEventListener("change",e=>{
    if(manual)return
    theme=e.matches?"dark":"light"
    apply()
  })
  button.onclick=()=>{
   manual=true
   theme=theme==="light"?"dark":"light"
   apply()
   try{localStorage.setItem("theme",theme)}catch{}
  }
 })
})()`
