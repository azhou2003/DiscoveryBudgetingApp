import "./style.css";

export const metadata = {
  title: "Discovery · Personal budget",
  description: "Plan your monthly budget and retirement in your browser.",
};
export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
