import { useEffect, useId, useState } from 'react';
import mermaid from 'mermaid';
import { Code2, Maximize2, X } from 'lucide-react';

export function MermaidDiagram({
  code,
  title,
  caption,
}: {
  code: string;
  title?: string;
  caption?: string;
}) {
  const uid = useId().replace(/:/g, '_');
  const [svg, setSvg] = useState<string>('');
  const [renderError, setRenderError] = useState<string | null>(null);
  const [showSource, setShowSource] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: 'base',
      themeVariables: {
        primaryColor: '#EFEBE1',
        primaryTextColor: '#242522',
        primaryBorderColor: '#DED9CD',
        lineColor: '#77766F',
        secondaryColor: '#FDFCF9',
        tertiaryColor: '#F7F5EF',
      },
    });

    mermaid
      .render(`lnm_mermaid_${uid}`, code)
      .then(({ svg: renderedSvg }) => {
        if (!cancelled) {
          setSvg(renderedSvg);
          setRenderError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setRenderError(err instanceof Error ? err.message : 'Unable to render Mermaid diagram');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [code, uid]);

  return (
    <>
      <div className="mt-3 rounded-lg border border-[#DED9CD] bg-[#FDFCF9] p-3.5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div>
            {title && <div className="text-xs font-semibold text-[#242522]">{title}</div>}
            {caption && <div className="text-[11px] text-[#77766F]">{caption}</div>}
          </div>
          <div className="flex items-center gap-1.5">
            {!renderError && svg && (
              <button
                type="button"
                onClick={() => setExpanded(true)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#DED9CD] bg-[#EFEBE1] px-2 py-1 text-[11px] font-medium text-[#242522] hover:bg-[#E6E0D3]"
                aria-label="Expand diagram"
              >
                <Maximize2 className="h-3 w-3" />
                Expand
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowSource((v) => !v)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#DED9CD] bg-[#FDFCF9] px-2 py-1 text-[11px] font-medium text-[#77766F] hover:bg-[#EFEBE1] hover:text-[#242522]"
            >
              <Code2 className="h-3 w-3" />
              {showSource ? 'Diagram' : 'Source'}
            </button>
          </div>
        </div>

        {showSource || renderError ? (
          <pre className="overflow-x-auto rounded-md bg-[#242522] p-3 font-mono text-[11px] text-[#F7F5EF]">
            {code}
          </pre>
        ) : (
          <div
            className="flex justify-center overflow-x-auto py-1"
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        )}
      </div>

      {expanded && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#242522]/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={title || 'Expanded visualization'}
        >
          <div className="flex max-h-[90vh] w-full max-w-5xl flex-col rounded-lg border border-[#DED9CD] bg-[#FDFCF9] p-5">
            <div className="mb-3 flex items-center justify-between border-b border-[#DED9CD] pb-3">
              <div>
                <h3 className="font-serif-editorial text-lg text-[#242522]">
                  {title || 'Concept Visualization'}
                </h3>
                {caption && <p className="text-xs text-[#77766F]">{caption}</p>}
              </div>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="cursor-pointer rounded-md border border-[#DED9CD] p-1.5 text-[#77766F] hover:bg-[#EFEBE1] hover:text-[#242522]"
                aria-label="Close expanded visualization"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div
              className="flex flex-1 items-center justify-center overflow-auto rounded-md bg-[#F7F5EF] p-4"
              dangerouslySetInnerHTML={{ __html: svg }}
            />
          </div>
        </div>
      )}
    </>
  );
}
