import { InboxPanel } from '../panels/InboxPanel';

export function EmailApp() {
  return (
    <div className="h-full min-h-0 overflow-y-auto bg-zinc-950 p-3 text-zinc-200">
      <InboxPanel />
    </div>
  );
}
