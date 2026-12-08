import type { NextConfig } from "next";

const config: NextConfig = {
  env: {
    NEXT_PUBLIC_BACKEND_HOST: process.env.NEXT_PUBLIC_BACKEND_HOST || process.env.VITE_BACKEND_HOST || "",
  },
};

export default config;
