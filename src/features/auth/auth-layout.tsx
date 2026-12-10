import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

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
    <main className="grid min-h-svh place-items-center bg-muted p-4">
      <div className="grid w-full max-w-sm gap-4">
        <p className="text-center text-lg font-semibold">{t('appName')}</p>
        <Card>
          {title || description ? (
            <CardHeader>
              {title ? <CardTitle className="text-xl">{title}</CardTitle> : null}
              {description ? <CardDescription>{description}</CardDescription> : null}
            </CardHeader>
          ) : null}
          <CardContent className="grid gap-4">{children}</CardContent>
        </Card>
      </div>
    </main>
  );
}
