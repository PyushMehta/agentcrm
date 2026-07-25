import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function Home() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 bg-white text-center dark:bg-black">
      <h1 className="text-4xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
        AgentCRM
      </h1>
      <p className="text-lg text-zinc-500 dark:text-zinc-400">
        AI-native CRM starter kit
      </p>
      <div className="flex gap-3">
        <Link href="/contacts">
          <Button>Go to contacts</Button>
        </Link>
        <Link href="/login">
          <Button variant="outline">Log in</Button>
        </Link>
      </div>
    </div>
  );
}
