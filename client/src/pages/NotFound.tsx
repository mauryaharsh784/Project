import { EmptyState } from "@/components/ui/States";
import { Button } from "@/components/ui/Button";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

export default function NotFound() {
  useDocumentTitle("Page not found");
  return (
    <div className="container-page py-24">
      <EmptyState title="That page doesn't exist" body="The link may be broken or the page may have moved." action={<Button to="/">Back to home</Button>} />
    </div>
  );
}
