export async function GET(request) {
  const id = new URL(request.url, "http://localhost").searchParams.get("id") || "";
  if (!/^[\w-]{20,}$/.test(id)) return new Response("Bad link", {status: 400});
  const file = await fetch(
    "https://drive.usercontent.google.com/download?export=download&confirm=t&id=" + id);
  if (!file.ok || (file.headers.get("content-type") || "").includes("text/html"))
    return new Response("Not available", {status: 403});
  const info = file.headers.get("content-disposition") || "";
  const coded = info.match(/filename\*=UTF-8''([^;]+)/i);
  const plain = info.match(/filename="([^"]+)"/i);
  return new Response(file.body, {headers: {
    "content-type": "application/pdf",
    "cache-control": "no-store",
    "x-name": coded ? coded[1] : encodeURIComponent(plain ? plain[1] : "Newspaper.pdf")
  }});
}
