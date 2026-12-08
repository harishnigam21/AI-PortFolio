"use client";

import { useState } from "react";
import { HiOutlineChatBubbleLeftRight } from "react-icons/hi2";

import ChatWindow from "./ChatWindow";
const ChatWidget = () => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      {/* Floating Button */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          type="button" aria-label="Open portfolio chat" className="chat-launcher"
        >
          <HiOutlineChatBubbleLeftRight aria-hidden="true" />
        </button>
      )}

      {/* Chat Window */}
      {isOpen && <ChatWindow setIsOpen={setIsOpen}/>}
    </>
  );
};

export default ChatWidget;
