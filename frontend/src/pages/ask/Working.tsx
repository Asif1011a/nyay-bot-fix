export function Working({ text }: { text: string }) {
  return (
    <p role="status" className="mt-10 flex items-center gap-3 text-lg text-soft">
      <span aria-hidden="true" className="size-3 animate-pulse rounded-full bg-mark" />
      {text}
    </p>
  );
}
