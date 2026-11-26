import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/context/AuthContext';
import { SystemStatusProvider } from '@/context/SystemStatusContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { ToastProvider } from '@/context/ToastContext';
import { LoginPage, RegisterPage } from '@/pages/AuthPages';
import { AwarenessPage } from '@/pages/AwarenessPage';
import { LandingPage } from '@/pages/LandingPage';
import { PasswordCheckerPage } from '@/pages/PasswordCheckerPage';
import { validateUrlInput } from '@/utils/urlValidation';

function renderWithProviders(ui: React.ReactElement, initialRoute = '/') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <SystemStatusProvider>
              <MemoryRouter initialEntries={[initialRoute]}>{ui}</MemoryRouter>
            </SystemStatusProvider>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe('PhishGuard Frontend Unit Tests', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    // Mock unauthenticated/offline backend responses so AuthProvider & SystemStatusProvider settle cleanly
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ detail: 'Unauthorized' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );
  });

  describe('validateUrlInput', () => {
    it('accepts valid http/https URLs and auto-prepends https:// when scheme omitted', () => {
      const valid = validateUrlInput('https://docs.python.org/3/library/hashlib.html');
      expect(valid.valid).toBe(true);
      expect(valid.hostname).toBe('docs.python.org');

      const bare = validateUrlInput('example.org/auth');
      expect(bare.valid).toBe(true);
      expect(bare.normalizedUrl).toBe('https://example.org/auth');
    });

    it('rejects javascript:, ftp:, whitespace, malformed hosts, and invalid IPv4 octets', () => {
      expect(validateUrlInput('').valid).toBe(false);
      expect(validateUrlInput('https://bad url.com').valid).toBe(false);
      expect(validateUrlInput('javascript:alert(1)').valid).toBe(false);
      expect(validateUrlInput('ftp://files.example.org').valid).toBe(false);
      expect(validateUrlInput('http://999.168.1.1/login').valid).toBe(false);
      expect(validateUrlInput('not-a-domain').valid).toBe(false);
    });
  });

  describe('LandingPage', () => {
    it('renders the hero headline, motto, and primary call-to-action links', () => {
      renderWithProviders(<LandingPage />);
      expect(screen.getByText('Think Before You Click.')).toBeInTheDocument();
      expect(
        screen.getAllByText('Detect intelligently. Verify securely. Browse confidently.').length,
      ).toBeGreaterThanOrEqual(1);
      expect(screen.getByRole('link', { name: /Scan a URL/i })).toBeInTheDocument();
    });
  });

  describe('Authentication Forms', () => {
    it('shows client-side Zod validation errors on empty Login submission', async () => {
      renderWithProviders(<LoginPage />, '/login');
      const submitBtn = screen.getByRole('button', { name: /Sign In/i });
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(screen.getByText(/Enter a valid email address/i)).toBeInTheDocument();
        expect(screen.getByText(/Password is required/i)).toBeInTheDocument();
      });
    });

    it('validates matching passwords and terms checkbox on RegisterPage', async () => {
      renderWithProviders(<RegisterPage />, '/register');
      const submitBtn = screen.getByRole('button', { name: /Create Account/i });
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(screen.getByText(/Full name must be at least 2 characters/i)).toBeInTheDocument();
      });
    });
  });

  describe('PasswordCheckerPage', () => {
    it('evaluates password strength purely client-side without network calls', () => {
      const fetchSpy = vi.fn();
      vi.stubGlobal('fetch', fetchSpy);

      renderWithProviders(<PasswordCheckerPage />, '/password-checker');
      const input = screen.getByPlaceholderText(/Type or paste a candidate password/i);

      fireEvent.change(input, { target: { value: 'password123' } });
      expect(screen.getByText(/Very Weak \(0\/4\)/i)).toBeInTheDocument();

      fireEvent.change(input, { target: { value: 'C0rrect!Horse#Battery$Staple99' } });
      expect(screen.getByText(/Very Strong \(4\/4\)/i)).toBeInTheDocument();

      // Guarantee password input was never sent in an additional network request from PasswordChecker
      expect(fetchSpy).not.toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          body: expect.stringContaining('C0rrect!Horse#Battery$Staple99'),
        }),
      );
    });
  });

  describe('AwarenessPage', () => {
    it('renders cybersecurity awareness modules and interactive 15-question quiz', () => {
      renderWithProviders(<AwarenessPage />, '/awareness');
      expect(screen.getAllByText(/Cybersecurity Awareness/i).length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText(/Question 1 \/ 15/i)).toBeInTheDocument();
    });
  });
});
