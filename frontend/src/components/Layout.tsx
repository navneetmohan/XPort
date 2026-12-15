import React from 'react';
import { Navbar } from './Navbar';
import { ShieldAlert } from 'lucide-react';

interface LayoutProps {
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({ children }) => {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Navbar />

      <main style={{ flex: 1, padding: '1.5rem 0 2.5rem' }}>
        <div className="container">{children}</div>
      </main>

      {/* Mandatory Disclaimer from SRS Section 9 */}
      <footer
        style={{
          borderTop: '1px solid var(--border-color)',
          background: 'var(--bg-footer)',
          padding: '1rem 0',
          marginTop: 'auto',
        }}
      >
        <div
          className="container"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '0.76rem',
            color: 'var(--text-muted)',
            flexWrap: 'wrap',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <ShieldAlert size={15} color="var(--accent-amber)" style={{ flexShrink: 0 }} />
            <span>
              <strong>Ethical AI &amp; Decision-Support Notice:</strong> XPort is an academic decision-support framework. Recommendations do not constitute regulated financial advice.
            </span>
          </div>
          <div style={{ fontWeight: 500 }}>
            XPort Analytics Platform • Rajagiri School of Engineering &amp; Technology
          </div>
        </div>
      </footer>
    </div>
  );
};
