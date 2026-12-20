import app from "../apps/api/dist/app.js";

export default function handler(request, response) {
  const url = new URL(request.url, "http://localhost");
  if (url.pathname === "/api/handler") {
    const route = url.searchParams.get("route");
    if (route && /^[a-z0-9/-]+$/.test(route)) request.url = "/api/" + route;
  }
  return app(request, response);
}
