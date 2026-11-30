import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { SignInRequiredError } from "../lib/watchlistAdd";
import { useWatchlist } from "./watchlistStore";

// S3-04: what "Add to watchlist" does on the company page and the dashboard rows. The toast
// follows the API's answer (AC 1, AC 5); without a session the user is sent to the login
// page, which says why (AC 4). It's a new history entry, so Back returns to the company.
export function useAddToWatchlist() {
  const navigate = useNavigate();
  const { add } = useWatchlist();
  const [toast, setToast] = useState<"success" | "error" | null>(null);

  const addCompany = (ticker: string) => {
    add(ticker).then(() => setToast("success"), (error: unknown) => {
      if (error instanceof SignInRequiredError) navigate("/login", { state: { notice: error.message } });
      else setToast("error");
    });
  };

  return { addCompany, toast, clearToast: () => setToast(null) };
}
