import React from "react";
import ReactMarkdown, { type ExtraProps } from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeRaw from "rehype-raw";
import rehypeSanitize from "rehype-sanitize";
export default function ReadmeViewer({ content }: { content: string }) {
  return (
    <article className="readme-content w-full pb-5 wrap-anywhere">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeRaw, rehypeSanitize]}
        components={{
          h1: ({ children }) => {
            const text = String(children);
            const id = text.toLowerCase().replace(/\s+/g, "-");
            return (
              <h1 className="text-3xl font-bold" id={id}>
                {children}
              </h1>
            );
          },
          h2: ({ children }) => {
            const text = String(children);
            const id = text.toLowerCase().replace(/\s+/g, "-");
            return (
              <h2 className="text-2xl font-semibold" id={id}>
                {children}
              </h2>
            );
          },
          h3: ({ children }) => {
            const text = String(children);
            const id = text.toLowerCase().replace(/\s+/g, "-");
            return (
              <h3 className="text-xl font-semibold" id={id}>
                {children}
              </h3>
            );
          },
          hr: () => {
            return <hr className="mt-6" />;
          },
          table: ({ children }) => (
            <div className="readme-table-scroll" tabIndex={0} role="region" aria-label="README table">
              <table>{children}</table>
            </div>
          ),
          p: ({ children }) => {
            const childArray = React.Children.toArray(children);

            // 🔥 remove text nodes (like "\n")
            const elements = childArray.filter(
              (child) => typeof child === "object",
            );

            const isImage = (child: React.ReactNode) =>
              React.isValidElement<ExtraProps>(child)
              && (child.type === "img" || child.props.node?.tagName === "img");

            const allImages = elements.length > 0 && elements.every(isImage);

            if (allImages) {
              return (
                <div className="flex flex-wrap gap-4">
                  {elements.map((child, i) => (
                    <React.Fragment key={i}>{child}</React.Fragment>
                  ))}
                </div>
              );
            }

            return <p>{children}</p>;
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </article>
  );
}
