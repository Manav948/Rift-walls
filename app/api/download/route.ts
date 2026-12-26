import { NextResponse } from "next/server";

const LATEST_RELEASE_API = "https://api.github.com/repos/dipesht16/Rift/releases/latest";
const RELEASES_LIST_API = "https://api.github.com/repos/dipesht16/Rift/releases?per_page=10";
const LATEST_RELEASE_PAGE = "https://github.com/dipesht16/Rift/releases/latest";

type GitHubAsset = {
  name?: string;
  state?: string;
  browser_download_url?: string;
};

type GitHubRelease = {
  draft?: boolean;
  prerelease?: boolean;
  assets?: GitHubAsset[];
};

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
  "CDN-Cache-Control": "no-store",
  "Vercel-CDN-Cache-Control": "no-store",
  Pragma: "no-cache",
  Expires: "0",
};

function getGitHubHeaders(): HeadersInit {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "rift-website",
    "X-GitHub-Api-Version": "2022-11-28",
  };

  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }

  return headers;
}

function findUploadedUniversalApk(release: GitHubRelease): string | null {
  if (release.draft || release.prerelease) return null;

  const uploadedApks = (release.assets ?? []).filter(
    (asset) =>
      asset.browser_download_url &&
      asset.name?.toLowerCase().endsWith(".apk") &&
      (asset.state === undefined || asset.state === "uploaded"),
  );

  const universalApk = uploadedApks.find((asset) =>
    asset.name?.toLowerCase().includes("universal"),
  );

  return universalApk?.browser_download_url ?? uploadedApks[0]?.browser_download_url ?? null;
}

function redirectNoCache(url: string) {
  return NextResponse.redirect(url, {
    status: 302,
    headers: NO_CACHE_HEADERS,
  });
}

export async function GET() {
  const headers = getGitHubHeaders();

  try {
    const latestResponse = await fetch(LATEST_RELEASE_API, {
      headers,
      cache: "no-store",
    });

    if (latestResponse.ok) {
      const latestRelease = (await latestResponse.json()) as GitHubRelease;
      const latestApkUrl = findUploadedUniversalApk(latestRelease);
      if (latestApkUrl) {
        return redirectNoCache(latestApkUrl);
      }
    }

    // If /releases/latest fails or its APK is still uploading, pick the newest published release with an uploaded APK
    const listResponse = await fetch(RELEASES_LIST_API, {
      headers,
      cache: "no-store",
    });

    if (listResponse.ok) {
      const releases = (await listResponse.json()) as GitHubRelease[];
      for (const release of releases) {
        const apkUrl = findUploadedUniversalApk(release);
        if (apkUrl) {
          return redirectNoCache(apkUrl);
        }
      }
    }
  } catch {
    // Fall back to the version-less latest release page if GitHub API is unreachable
  }

  return redirectNoCache(LATEST_RELEASE_PAGE);
}
