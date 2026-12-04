import { redirect } from 'next/navigation';

// The calendar is the home screen; guests are sent on to /login by the proxy.
export default function HomePage() {
  redirect('/calendar');
}
