import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { toast } from "@/components/ui/toast";
import { currentUserQueryOptions } from "@/lib/auth/queries";
import { withProfileSyncTimeout } from "@/lib/mde/profile-sync";

const failureToast = "mde-profile-sync";

export function MdeProfileSync() {
  const person = useQuery(currentUserQueryOptions()).data?.id;
  useEffect(() => {
    if (!person) return;
    const controller = new AbortController();
    let running = false;
    const run = () => {
      if (running || controller.signal.aborted) return;
      running = true;
      toast.close(failureToast);
      // The async wrapper also turns synchronous setup failures into a rejection.
      void withProfileSyncTimeout(controller.signal).then(
        () => {
          running = false;
          if (!controller.signal.aborted) toast.close(failureToast);
        },
        () => {
          running = false;
          if (controller.signal.aborted) return;
          toast.add({
            id: failureToast,
            type: "error",
            title: "MDE business profile could not sync.",
            description:
              "Your OpenBot sign-in is unchanged. Retry to connect your business profile.",
            actionProps: { children: "Retry", onClick: run },
          });
        },
      );
    };
    run();
    return () => {
      controller.abort();
      toast.close(failureToast);
    };
  }, [person]);
  return null;
}
