"use client";

import { useEffect } from "react";
import { backendHost } from "../services/api";

export default function TrackVisit() {
  useEffect(() => {
    if (localStorage.getItem("visited")) return;

    localStorage.setItem("visited", "true");
    void fetch(`${backendHost}/new_user`, { method: "POST" })
      .then((response) => {
        if (!response.ok) localStorage.removeItem("visited");
      })
      .catch(() => localStorage.removeItem("visited"));
  }, []);

  return null;
}
