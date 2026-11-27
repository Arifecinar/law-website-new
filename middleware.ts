import type { NextRequest } from "next/server"
import { NextResponse } from "next/server"
import { ADMIN_COOKIE_NAME, DEFAULT_SESSION_MAX_AGE, verifyAdminSessionToken } from "@/lib/auth"

/* -------------------------------------------------------------------------- */
/* STATIC & SYSTEM PATH CONTROLS                                              */
/* -------------------------------------------------------------------------- */

function isStaticAsset(pathname: string): boolean {
  return (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/public") ||
    pathname === "/favicon.ico" ||
    pathname.endsWith(".png") ||
    pathname.endsWith(".jpg") ||
    pathname.endsWith(".jpeg") ||
    pathname.endsWith(".webp") ||
    pathname.endsWith(".svg") ||
    pathname.endsWith(".ico") ||
    pathname.endsWith(".css") ||
    pathname.endsWith(".js") ||
    pathname.endsWith(".woff") ||
    pathname.endsWith(".woff2") ||
    pathname.endsWith(".ttf") ||
    pathname.endsWith(".eot") ||
    pathname.endsWith(".mp4") ||
    pathname.endsWith(".webm")
  )
}

function isSystemPath(pathname: string): boolean {
  return (
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml" ||
    pathname.startsWith("/api")
  )
}

/* -------------------------------------------------------------------------- */
/* MIDDLEWARE                                                                 */
/* -------------------------------------------------------------------------- */

export async function middleware(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl
  const host = request.headers.get("host") || ""

  /* 0️⃣ WWW + TRAILING SLASH — tek geçişte normalize (redirect zincirini önler) */
  const normalizedHost = host.split(":")[0].toLowerCase()
  const isNonWww = normalizedHost === "taslawfirm.com.tr"
  const hasTrailingSlash = pathname !== "/" && pathname.endsWith("/")

  if (isNonWww || hasTrailingSlash) {
    const url = request.nextUrl.clone()
    if (isNonWww) {
      url.host = "www.taslawfirm.com.tr"
      url.port = ""
    }
    if (hasTrailingSlash) {
      url.pathname = pathname.replace(/\/+$/, "")
    }
    return NextResponse.redirect(url, { status: 301 })
  }

  /* YENİ: ESKİ WORDPRESS KALINTILARINI YUT (#1 SEO FIX) */
  // Sadece /tr/makaleler dışındaki yollarda (örn. /?cat=5) veya sayısal WordPress cat ID'lerinde yönlendir
  if (searchParams.has("cat")) {
    const catValue = searchParams.get("cat") || ""
    if (pathname !== "/tr/makaleler" || /^\d+$/.test(catValue)) {
      const url = request.nextUrl.clone()
      url.searchParams.delete("cat")
      url.pathname = "/tr/makaleler"
      return NextResponse.redirect(url, { status: 301 })
    }
  }

  /* 1️⃣ STATIC FILES VE API'YE DOKUNMA */
  if (isStaticAsset(pathname) || isSystemPath(pathname)) {
    return NextResponse.next()
  }

  /* 2️⃣ ADMIN AUTH (DEĞİŞMEDİ) */
  if (pathname.startsWith("/admin") || pathname.startsWith("/api/admin")) {
    return handleAdminAuth(request, pathname)
  }

  /* 3️⃣ ÇAPRAZ DİL REDIRECT'LERİ (SEO FIX) */
  const crossLangRedirect = getCrossLanguageRedirect(pathname)
  if (crossLangRedirect) {
    const url = request.nextUrl.clone()
    url.pathname = crossLangRedirect
    return NextResponse.redirect(url, { status: 301 })
  }


  /* 4️⃣ ROOT → /tr (301 REDIRECT — Google canonical için şart) */
  if (pathname === "/") {
    const url = request.nextUrl.clone()
    url.pathname = "/tr"
    return NextResponse.redirect(url, { status: 301 })
  }

  /* 5️⃣ LOCALE PATHS NORMAL DEVAM ETSİN */
  if (pathname.startsWith("/tr") || pathname.startsWith("/en")) {
    const locale = pathname.startsWith("/en") ? "en" : "tr"
    const response = NextResponse.next()
    response.headers.set("x-locale", locale)
    return response
  }

  /* 6️⃣ LEGACY URL → DOĞRU DİL PREFIX */

  const firstSegment = pathname.split("/")[1]

  const knownTrSlugs = [
    "hakkimizda",
    "iletisim",
    "makaleler",
    "calisma-alanlari",
    "online-randevu"
  ]

  const knownEnSlugs = [
    "about",
    "contact",
    "articles",
    "practice-areas",
    "appointment"
  ]

  if (knownTrSlugs.includes(firstSegment)) {
    const url = request.nextUrl.clone()
    url.pathname = `/tr${pathname}`
    return NextResponse.redirect(url, { status: 301 })
  }

  if (knownEnSlugs.includes(firstSegment)) {
    const url = request.nextUrl.clone()
    url.pathname = `/en${pathname}`
    return NextResponse.redirect(url, { status: 301 })
  }

  /* 7️⃣ FALLBACK: Locale eki olmayan bilinmeyen URL'ler → /tr'ye yönlendir */
  const pathnameIsMissingLocale = !pathname.startsWith('/tr') && !pathname.startsWith('/en')
  if (pathnameIsMissingLocale && !pathname.includes('.')) {
    const url = request.nextUrl.clone()
    url.pathname = `/tr${pathname}`
    return NextResponse.redirect(url, { status: 301 })
  }

  return NextResponse.next()
}

/* -------------------------------------------------------------------------- */
/* CROSS-LANGUAGE REDIRECT RULES (SEO)                                        */
/* -------------------------------------------------------------------------- */

function getCrossLanguageRedirect(pathname: string): string | null {
  // DEAD PAGES — hiç oluşturulmamış sayfalar → ana sayfaya yönlendir
  if (pathname === "/en/legal-notice" || pathname === "/tr/legal-notice") {
    return pathname.startsWith("/en") ? "/en" : "/tr"
  }

  // Eski /av-kadir-tas URL'i → /tr/hakkimizda
  if (pathname === "/av-kadir-tas" || pathname === "/tr/av-kadir-tas") {
    return "/tr/hakkimizda"
  }

  // EN path'te Türkçe slug kullanımı → doğru EN path'e yönlendir
  if (pathname.startsWith("/en/makaleler")) {
    return pathname.replace("/en/makaleler", "/en/articles")
  }
  if (pathname.startsWith("/en/hakkimizda")) {
    return "/en/about"
  }
  if (pathname.startsWith("/en/iletisim")) {
    return "/en/contact"
  }
  if (pathname.startsWith("/en/calisma-alanlari")) {
    return pathname.replace("/en/calisma-alanlari", "/en/practice-areas")
  }
  if (pathname.startsWith("/en/online-randevu")) {
    return "/en/appointment"
  }


  // TR path'te İngilizce slug kullanımı → doğru TR path'e yönlendir
  if (pathname.startsWith("/tr/articles")) {
    return pathname.replace("/tr/articles", "/tr/makaleler")
  }
  if (pathname.startsWith("/tr/about")) {
    return "/tr/hakkimizda"
  }
  if (pathname.startsWith("/tr/contact")) {
    return "/tr/iletisim"
  }
  if (pathname.startsWith("/tr/practice-areas")) {
    return pathname.replace("/tr/practice-areas", "/tr/calisma-alanlari")
  }
  if (pathname.startsWith("/tr/appointment")) {
    return "/tr/online-randevu"
  }

  return null
}

/* -------------------------------------------------------------------------- */
/* ADMIN AUTH                                                                 */
/* -------------------------------------------------------------------------- */

async function handleAdminAuth(request: NextRequest, pathname: string) {

  if (
    pathname === "/admin/login" ||
    pathname === "/api/admin/login" ||
    pathname === "/api/admin/logout"
  ) {
    return NextResponse.next()
  }

  const token = request.cookies.get(ADMIN_COOKIE_NAME)?.value || ""
  const secret = process.env.ADMIN_SESSION_SECRET || ""

  const isValid = secret
    ? await verifyAdminSessionToken(secret, token, DEFAULT_SESSION_MAX_AGE)
    : false

  if (!isValid) {
    if (pathname.startsWith("/api/admin")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const url = request.nextUrl.clone()
    url.pathname = "/admin/login"
    url.searchParams.set("next", pathname)
    return NextResponse.redirect(url)
  }

  return NextResponse.next()
}

/* -------------------------------------------------------------------------- */

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
}