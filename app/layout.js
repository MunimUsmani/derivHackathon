import "./globals.css";

export const metadata = {
  title: "AI Mystery Shopper MVP",
  description: "Signup friction detector with Playwright + AI report",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <div className="container">
          {children}
        </div>
      </body>
    </html>
  );
}
