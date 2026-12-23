/** Texto das lições: só **negrito** e `código`. Nada vira HTML. */
export function Rico({ children }: { children: string }) {
  return children.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((parte, i) => {
    if (parte.length > 4 && parte.startsWith("**") && parte.endsWith("**")) {
      return <strong key={i} className="font-semibold text-white">{parte.slice(2, -2)}</strong>;
    }
    if (parte.length > 2 && parte.startsWith("`") && parte.endsWith("`")) {
      return <code key={i} className="rounded-md bg-chao px-1.5 py-0.5 font-mono text-[0.88em] text-lima">{parte.slice(1, -1)}</code>;
    }
    return parte;
  });
}
