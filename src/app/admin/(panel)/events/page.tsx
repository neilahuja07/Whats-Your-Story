import { init } from "@/lib/bootstrap";
import { EventsManager } from "@/components/admin/EventsManager";

export const dynamic = "force-dynamic";

export default function AdminEventsPage() {
  init();
  return <EventsManager />;
}
