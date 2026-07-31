import { hashNonce } from '@/auth/wallet/client-helpers';
import { provisionUser } from '@/lib/server/users';
import { MiniKit } from '@worldcoin/minikit-js';
import type { MiniAppWalletAuthSuccessPayload } from '@worldcoin/minikit-js/commands';
import { verifySiweMessage } from '@worldcoin/minikit-js/siwe';
import NextAuth, { type DefaultSession } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';

declare module 'next-auth' {
  interface User {
    walletAddress: string;
    username: string;
    profilePictureUrl: string;
    needsOnboarding: boolean;
  }

  interface Session {
    user: {
      walletAddress: string;
      username: string;
      profilePictureUrl: string;
      needsOnboarding: boolean;
    } & DefaultSession['user'];
  }
}

// Auth configuration for Wallet Auth based sessions
// For more information on each option (and a full list of options) go to
// https://authjs.dev/getting-started/authentication/credentials
export const { handlers, signIn, signOut, auth } = NextAuth({
  trustHost: true,
  secret: process.env.AUTH_SECRET,
  session: { strategy: 'jwt', maxAge: 30 * 24 * 60 * 60 }, // 30 days
  providers: [
    Credentials({
      name: 'World App Wallet',
      credentials: {
        nonce: { label: 'Nonce', type: 'text' },
        signedNonce: { label: 'Signed Nonce', type: 'text' },
        finalPayloadJson: { label: 'Final Payload', type: 'text' },
      },
      // @ts-expect-error TODO
      authorize: async ({
        nonce,
        signedNonce,
        finalPayloadJson,
      }: {
        nonce: string;
        signedNonce: string;
        finalPayloadJson: string;
      }) => {
        // Whole body wrapped so a thrown error logs its real cause instead of
        // silently surfacing as a generic CredentialsSignin with no diagnostics.
        try {
          console.log('[auth] authorize attempt started', {
            hasNonce: typeof nonce === 'string' && nonce.length > 0,
            hasSignedNonce: typeof signedNonce === 'string' && signedNonce.length > 0,
            hasFinalPayload: typeof finalPayloadJson === 'string' && finalPayloadJson.length > 0,
            env: {
              HMAC_SECRET_KEY: Boolean(process.env.HMAC_SECRET_KEY),
              AUTH_SECRET: Boolean(process.env.AUTH_SECRET),
              DATABASE_URL: Boolean(process.env.DATABASE_URL),
            },
          });

          const expectedSignedNonce = hashNonce({ nonce });
          if (signedNonce !== expectedSignedNonce) {
            console.error('[auth] Invalid signed nonce:', { received: signedNonce, expected: expectedSignedNonce });
            return null;
          }

          const finalPayload: MiniAppWalletAuthSuccessPayload = JSON.parse(finalPayloadJson);

          console.log('[auth] verifying SIWE message for address:', finalPayload.address);
          const result = await verifySiweMessage(finalPayload, nonce);
          if (!result.isValid || !result.siweMessageData.address) {
            console.error('[auth] SIWE verification failed:', result);
            return null;
          }

          const walletAddress = result.siweMessageData.address;

          // Fetch user info from MiniKit, but do not let username lookup failures block authentication
          let userInfo: { username?: string; profilePictureUrl?: string } | null = null;
          try {
            console.log('[auth] fetching user info from MiniKit for:', walletAddress);
            userInfo = await MiniKit.getUserInfo(walletAddress);
          } catch (e) {
            console.warn('[auth] MiniKit.getUserInfo failed non-fatally:', e instanceof Error ? e.message : e);
          }

          console.log('[auth] provisioning user in database');
          const { userId, needsOnboarding } = await provisionUser({
            walletAddress,
            displayName: userInfo?.username ?? null,
          });
          console.log('[auth] authorize successful for user:', userId);

          return {
            id: userId,
            walletAddress,
            needsOnboarding,
            username: userInfo?.username ?? '',
            profilePictureUrl: userInfo?.profilePictureUrl ?? '',
          };
        } catch (err) {
          console.error('[auth] authorize failed:', err instanceof Error ? `${err.name}: ${err.message}` : err);
          if (err instanceof Error && err.stack) console.error(err.stack);
          return null;
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.userId = user.id;                     // UUID
        token.walletAddress = user.walletAddress;   // 0x address
        token.username = user.username;
        token.profilePictureUrl = user.profilePictureUrl;
        token.needsOnboarding = user.needsOnboarding;
      }

      return token;
    },
    session: async ({ session, token }) => {
      if (token.userId) {
        session.user.id = token.userId as string;
        session.user.walletAddress = token.walletAddress as string;
        session.user.username = (token.username as string) ?? '';
        session.user.profilePictureUrl = (token.profilePictureUrl as string) ?? '';
        session.user.needsOnboarding = (token.needsOnboarding as boolean) ?? false;
      }

      return session;
    },
  },
});
