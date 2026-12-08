"use client";

import { useEffect } from "react";
import { backendHost } from "../services/api";

export default function TrackVisit() {
  useEffect(() => {
    const hostname = window.location.hostname;
    if (/^(?:localhost\.?|127(?:\.\d{1,3}){3}|\[::1\])$/i.test(hostname)) return;
    if (localStorage.getItem("visited")) return;

    localStorage.setItem("visited", "true");
    void fetch(`${backendHost.replace(/\/+$/, "")}/new_user`, { method: "POST" })
      .then((response) => {
        if (!response.ok || response.status === 204) localStorage.removeItem("visited");
      })
      .catch(() => localStorage.removeItem("visited"));
  }, []);

  return null;
}
