import axios from "axios";
import type { Message } from "../types/chat";

export const backendHost = process.env.NEXT_PUBLIC_BACKEND_HOST || "http://localhost:8000";

const API = axios.create({
  baseURL: backendHost,
});

export const sendMessage = async (messages: Message[]) => {
  const response = await API.post("/api/chat", {
    messages: messages,
  });

  return response.data;
};