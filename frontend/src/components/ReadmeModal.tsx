import { useEffect, useState } from "react";
import ReadmeViewer from "./ReadmeViewer";
import { fetchReadme, githubRepository } from "../services/github";
import { projectLink } from "../services/project-link";

type Props = {
  repo: string | null;
  isOpen: boolean;
  onClose: () => void;
};

export default function ReadmeModal({ repo, isOpen, onClose }: Props) {
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!isOpen || !repo) return;
    const reference = githubRepository(repo);
    if (!reference) return;
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setFailed(false);
      setContent("");
      try {
        const md = await fetchReadme(reference.owner, reference.repo);
        if (!cancelled) setContent(md);
      } catch {
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => { cancelled = true; };
  }, [isOpen, repo]);

  if (!isOpen) return null;

  return (
    <div className="readme-dialog fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center">
      <div className="w-[95%] h-[92%] bg-[#0d1117] rounded-2xl border border-gray-800 flex flex-col overflow-hidden shadow-2xl">
        {/* 🔥 HEADER */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800 bg-[#161b22]">
          <div>
            <h2 className="text-lg font-semibold text-white">
              {githubRepository(repo)?.repo ?? "Project README"}
            </h2>
            <p className="text-xs text-gray-400">README.md</p>
          </div>

          <div className="flex items-center gap-3">
            <a
              href={projectLink(repo ?? "")}
              target="_blank"
              rel="noreferrer"
              className="text-sm text-blue-400 hover:underline"
            >
              View on GitHub
            </a>

            <button
              type="button"
              aria-label="Close project details"
              onClick={onClose}
              className="text-gray-400 hover:text-white text-lg"
            >
              ✕
            </button>
          </div>
        </div>

        {/* 🔥 CONTENT */}
        <div className="flex min-h-0 flex-1 justify-center-safe overflow-y-auto overscroll-contain px-4 py-8">
          {loading ? (
            <div className="animate-pulse space-y-4 w-full">
              <div className="h-6 bg-gray-700 rounded w-1/3" />
              <div className="h-4 bg-gray-700 rounded w-full" />
              <div className="h-4 bg-gray-700 rounded w-5/6" />
            </div>
          ) : failed ? (
            <p role="status">README preview is unavailable.</p>
          ) : (
            <div className="w-full lg:w-[75%]">
              <ReadmeViewer content={content} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
