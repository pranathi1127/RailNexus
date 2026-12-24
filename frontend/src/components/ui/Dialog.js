import React, { useEffect, useRef } from "react";
import { IconClose } from "./Icons";

/**
 * Accessible native <dialog> wrapper following Modern Web Guidance:
 * - No redundant role="dialog" or aria-modal (native modal provides them)
 * - Opened via showModal() for top layer, inert page, Esc dismissal, focus return
 * - Light-dismiss fallback when closedBy is unsupported (e.g., Safari)
 */
export function ModalDialog({ open, onClose, title, titleId, children, footer, maxWidth = 640 }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = "";
      onClose?.();
    };
    dialog.addEventListener("close", handleClose);

    // Light dismiss fallback where HTMLDialogElement.prototype.closedBy is missing
    let cleanupPointer = () => {};
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      const outside = (e) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      const onDown = (e) => {
        pressedOutside = outside(e);
      };
      const onUp = (e) => {
        if (pressedOutside && outside(e) && dialog.open) {
          dialog.close();
        }
        pressedOutside = false;
      };
      dialog.addEventListener("pointerdown", onDown);
      dialog.addEventListener("pointerup", onUp);
      cleanupPointer = () => {
        dialog.removeEventListener("pointerdown", onDown);
        dialog.removeEventListener("pointerup", onUp);
      };
    }

    return () => {
      dialog.removeEventListener("close", handleClose);
      cleanupPointer();
    };
  }, [onClose]);

  const headingId = titleId || "modal-dialog-title";

  return (
    <dialog
      ref={ref}
      aria-labelledby={headingId}
      style={{ maxInlineSize: `min(${maxWidth}px, calc(100dvw - 2rem))` }}
      {...{ closedby: "any" }}
    >
      <div className="dialog-header">
        <h1 id={headingId} style={{ fontSize: "var(--font-size-lg)" }}>
          {title}
        </h1>
        <button
          type="button"
          className="btn btn-ghost btn-icon"
          onClick={() => ref.current?.close()}
          aria-label="Close dialog"
        >
          <IconClose size={18} />
        </button>
      </div>
      <div className="dialog-body">{children}</div>
      {footer ? <div className="dialog-footer">{footer}</div> : null}
    </dialog>
  );
}
