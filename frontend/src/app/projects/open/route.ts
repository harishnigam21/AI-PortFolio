import { fetchPortfolio } from "../../../services/portfolio";
import { checkProjectDestination, parseProjectUrl } from "../../../services/project-link-check";

function redirect(location: string) {
  return new Response(null, {
    status: 303,
    headers: { Location: location, "Cache-Control": "no-store" },
  });
}

export async function GET(request: Request) {
  const rawUrl = new URL(request.url).searchParams.get("url");
  const destination = rawUrl && parseProjectUrl(rawUrl);
  if (!destination) return redirect("/project-unavailable");

  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(5_000)]);
  try {
    const { projects, workedOn } = await fetchPortfolio(signal);
    const published = workedOn.some(({ link }) => link === rawUrl)
      || [...projects.MERN, ...projects.PHP, ...projects.WordPress]
        .some(({ link, githubLink }) => rawUrl === link || rawUrl === githubLink);

    if (published) {
      const available = await checkProjectDestination(destination, signal);
      if (available) return redirect(available.href);
    }
  } catch {
    // DNS, connection, and backend failures all lead to the same visitor-facing page.
  }

  return redirect("/project-unavailable");
}
