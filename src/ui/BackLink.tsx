import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from './button';
export function BackLink({
  to = '/',
  children = 'Do‘konga qaytish',
  className = '',
}: {
  to?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <Button
      asChild
      variant="outline"
      className={
        'min-h-11 border-primary/40 bg-primary/10 font-semibold text-primary hover:bg-primary/20 ' +
        className
      }
    >
      <Link to={to}>
        <ArrowLeft />
        {children}
      </Link>
    </Button>
  );
}
