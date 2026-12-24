const agent = {"user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) " +
  "AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"};
const isPage = r => (r.headers.get("content-type") || "").includes("text/html");
const say = (text, status) => new Response(text, {status,
  headers: {"content-type": "text/plain; charset=utf-8", "cache-control": "no-store"}});

export async function GET(request) {
  const id = new URL(request.url, "http://localhost").searchParams.get("id") || "";
  if (!/^[\w-]{20,}$/.test(id)) return say("Bad link", 400);
  const base = "https://drive.usercontent.google.com/download";
  let file = await fetch(base + "?export=download&confirm=t&id=" + id, {headers: agent});
  let html = isPage(file) ? await file.text() : "";

  // Large files: press "Download anyway" on the virus-scan page
  if (html.includes("download-form")) {
    const q = new URLSearchParams();
    for (const [tag] of html.matchAll(/<input[^>]*type="hidden"[^>]*>/g)) {
      const name = tag.match(/name="([^"]*)"/), value = tag.match(/value="([^"]*)"/);
      if (name) q.set(name[1], value ? value[1] : "");
    }
    file = await fetch(base + "?" + q, {headers: agent});
    html = isPage(file) ? await file.text() : "";
  }
  if (!file.ok || html) {
    const words = html.replace(/<(script|style)[\s\S]*?<\/\1>/g, " ")
      .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 500);
    return say("Google replied " + file.status + ": " + (words || "no message"), 403);
  }
  const info = file.headers.get("content-disposition") || "";
  const coded = info.match(/filename\*=UTF-8''([^;]+)/i);
  const plain = info.match(/filename="([^"]+)"/i);
  return new Response(file.body, {headers: {
    "content-type": "application/pdf",
    "cache-control": "no-store",
    "x-name": coded ? coded[1] : encodeURIComponent(plain ? plain[1] : "Newspaper.pdf")
  }});
}
