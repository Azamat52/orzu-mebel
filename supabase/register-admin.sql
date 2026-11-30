-- Replace the UUID with the confirmed password user's ID from Authentication > Users.
DO $$
DECLARE
    admin_id uuid := 'YOUR_AUTH_USER_UUID';
BEGIN
    INSERT INTO public.orzu_admins (user_id) VALUES (admin_id)
    ON CONFLICT (user_id) DO NOTHING;
    INSERT INTO public.orzu_admin_logins (user_id, username) VALUES (admin_id, 'admin')
    ON CONFLICT (user_id) DO UPDATE SET username = excluded.username;
END;
$$;
