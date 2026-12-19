import { Toaster as Sonner } from "sonner";
import { AlertTriangle, CheckCircle2, Info, Loader2, XCircle } from "lucide-react";

type ToasterProps = React.ComponentProps<typeof Sonner>;

/** Elixir's notice style: one consistent card, top-centre, below the app header. */
const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      className="toaster group"
      position="top-center"
      offset={76}
      mobileOffset={{ top: 72, left: 12, right: 12 }}
      gap={8}
      visibleToasts={3}
      icons={{
        success: <span className="elx-toast-icon bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"><CheckCircle2 className="h-4 w-4" /></span>,
        error: <span className="elx-toast-icon bg-red-500/15 text-red-600 dark:text-red-300"><XCircle className="h-4 w-4" /></span>,
        warning: <span className="elx-toast-icon bg-amber-500/15 text-amber-600 dark:text-amber-300"><AlertTriangle className="h-4 w-4" /></span>,
        info: <span className="elx-toast-icon bg-accent/15 text-accent"><Info className="h-4 w-4" /></span>,
        loading: <span className="elx-toast-icon bg-accent/15 text-accent"><Loader2 className="h-4 w-4 animate-spin" /></span>,
      }}
      toastOptions={{
        classNames: {
          toast:
            "elx-toast group toast !w-full !rounded-2xl !border !border-accent/25 !bg-card/95 !px-3.5 !py-3 !text-card-foreground !shadow-[0_12px_32px_-12px_rgba(7,42,43,0.45)] backdrop-blur-xl !gap-3 !items-center",
          title: "!text-[13px] !font-semibold !leading-snug",
          description: "!text-xs !leading-snug !text-muted-foreground",
          icon: "!m-0 !h-8 !w-8 !shrink-0",
          actionButton: "!rounded-lg !bg-accent !text-accent-foreground !text-xs !font-semibold !px-3 !h-8",
          cancelButton: "!rounded-lg !bg-muted !text-muted-foreground !text-xs !h-8",
          closeButton: "!bg-card !border-border",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
