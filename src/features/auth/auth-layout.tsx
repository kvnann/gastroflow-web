import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CONTENT_ID } from '@/features/navigation/focus-page';
import { LanguageSwitch } from './language-switch';

export function AuthLayout({
  title,
  description,
  children,
}: {
  title?: string;
  description?: string;
  children: ReactNode;
}) {
  const { t } = useTranslation('common');
  return (
    <main
      id={CONTENT_ID}
      tabIndex={-1}
      className="grid min-h-svh place-items-center bg-muted p-4 outline-none"
    >
      <div className="grid w-full max-w-sm gap-4">
        <p className="text-center text-lg font-semibold">{t('appName')}</p>
        <Card>
          {title || description ? (
            <CardHeader>
              {title ? (
                <CardTitle asChild className="text-xl">
                  <h1 tabIndex={-1} className="outline-none">
                    {title}
                  </h1>
                </CardTitle>
              ) : null}
              {description ? <CardDescription>{description}</CardDescription> : null}
            </CardHeader>
          ) : null}
          <CardContent className="grid gap-4">{children}</CardContent>
        </Card>
        <LanguageSwitch />
      </div>
    </main>
  );
}
