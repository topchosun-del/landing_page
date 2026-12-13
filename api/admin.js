import crypto from "node:crypto";

// 관리자 기능 전용 서버 함수.
// 관리자 비밀번호(ADMIN_PASSWORD)와 GitHub 토큰(GITHUB_TOKEN)은 Vercel 환경변수에만 두고
// 브라우저로는 절대 보내지 않습니다.
const OWNER = process.env.GITHUB_OWNER || "topchosun-del";
const REPO = process.env.GITHUB_REPO || "landing_page";
const DATA_PATH = "data/posts.json";
const BRANCH = process.env.GITHUB_BRANCH || "main";

function passwordOk(input) {
  const expected = process.env.ADMIN_PASSWORD || "";
  if (!expected || typeof input !== "string") return false;
  const a = crypto.createHash("sha256").update(input).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

async function savePosts(posts) {
  const token = (process.env.GITHUB_TOKEN || "").trim();
  if (!token) return { success: true, localOnly: true };

  const apiUrl = `https://api.github.com/repos/${OWNER}/${REPO}/contents/${DATA_PATH}`;
  const headers = {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "User-Agent": "pyeonggang-landing-admin",
  };

  let sha;
  const getRes = await fetch(`${apiUrl}?ref=${BRANCH}`, { headers });
  if (getRes.ok) sha = (await getRes.json()).sha;

  const body = {
    message: "Update posts data via Admin UI",
    content: Buffer.from(JSON.stringify(posts, null, 2), "utf8").toString("base64"),
    branch: BRANCH,
  };
  if (sha) body.sha = sha;

  const putRes = await fetch(apiUrl, {
    method: "PUT",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!putRes.ok) {
    return { success: false, status: putRes.status };
  }
  return { success: true };
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "POST only" });
  }

  if (!process.env.ADMIN_PASSWORD) {
    return res.status(503).json({ error: "관리자 비밀번호(ADMIN_PASSWORD)가 Vercel에 설정되지 않았습니다." });
  }

  const { action, password, posts } = req.body || {};
  if (!passwordOk(password)) {
    return res.status(401).json({ error: "비밀번호가 올바르지 않습니다." });
  }

  if (action === "login") {
    return res.status(200).json({ ok: true });
  }

  if (action === "save") {
    if (!Array.isArray(posts)) {
      return res.status(400).json({ error: "posts 형식이 올바르지 않습니다." });
    }
    try {
      const result = await savePosts(posts);
      return res.status(result.success ? 200 : 502).json(result);
    } catch (e) {
      return res.status(502).json({ success: false, error: "GitHub 저장 중 오류" });
    }
  }

  return res.status(400).json({ error: "알 수 없는 요청입니다." });
}
