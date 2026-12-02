// Shows the AI's Markdown answer as formatted text, with colored (highlighted) code blocks.
// react-markdown is SAFE: it never runs HTML or scripts from the answer (protects against XSS).
// rehype-highlight adds colors to code blocks, using the language name after ``` (e.g. ```python).
import ReactMarkdown from 'react-markdown';
import rehypeHighlight from 'rehype-highlight';
import 'highlight.js/styles/github-dark.css';

// detect: true = guess the language when the AI did not write it. Unknown languages stay plain.
const rehypePlugins = [[rehypeHighlight, { detect: true }]];

export default function Markdown({ children }) {
  return (
    <div className="markdown text-sm">
      <ReactMarkdown rehypePlugins={rehypePlugins}>{children}</ReactMarkdown>
    </div>
  );
}
