import Link from 'next/link'

import { SignOutButton } from '@/components/sign-out-button'
import { buttonVariants } from '@/components/ui/button'
import { createClient } from '@/lib/supabase/server'

export async function SiteHeader() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  const isSignedIn = Boolean(data?.claims)

  return (
    <header className="flex items-center justify-between border-b px-6 py-3">
      <Link href="/" className="font-heading font-semibold">
        my-project
      </Link>
      <nav className="flex items-center gap-2">
        {isSignedIn ? (
          <>
            <Link href="/trips" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
              내 여행
            </Link>
            <Link href="/settings" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
              Settings
            </Link>
            <SignOutButton />
          </>
        ) : (
          <Link href="/auth/login" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            Sign in
          </Link>
        )}
      </nav>
    </header>
  )
}
