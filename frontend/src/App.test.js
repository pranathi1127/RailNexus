import { render, screen } from "@testing-library/react";
import App from "./App";

test("renders RAILNEXUS navigation landmark and legal footer links", () => {
  render(<App />);
  expect(screen.getAllByText(/RAILNEXUS/i).length).toBeGreaterThanOrEqual(1);
  expect(screen.getByRole("navigation", { name: /primary/i })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /terms of use/i })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /privacy policy/i })).toBeInTheDocument();
});
