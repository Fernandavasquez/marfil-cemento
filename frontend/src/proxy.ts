import { NextResponse, type NextRequest } from "next/server";

/** Nombre de la cookie HttpOnly que pone el backend al iniciar sesión. */
const AUTH_COOKIE = "marfil_token";

/**
 * Chequeo optimista: si no hay cookie de sesión, manda al login.
 * La validación real del token la hace el backend en cada petición.
 */
export function proxy(request: NextRequest) {
  if (!request.cookies.has(AUTH_COOKIE)) {
    const url = new URL("/login", request.url);
    const destino = request.nextUrl.pathname;
    if (destino !== "/") url.searchParams.set("desde", destino);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  // Todo menos el login, los archivos de Next y los estáticos.
  matcher: ["/((?!login|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|ico)$).*)"],
};
