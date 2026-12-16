export function FaixaCor({ cores }: { cores: readonly string[] }) {
  return (
    <span aria-hidden="true" className="flex h-5 w-1.5 shrink-0 overflow-hidden rounded-full">
      {cores.map((cor, indice) => (
        <span key={indice} className="flex-1" style={{ backgroundColor: cor }} />
      ))}
    </span>
  );
}
