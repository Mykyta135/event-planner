'use client';

import LogoutIcon from '@mui/icons-material/Logout';
import PersonRemoveIcon from '@mui/icons-material/PersonRemove';
import Avatar from '@mui/material/Avatar';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Typography from '@mui/material/Typography';
import { useState, useTransition } from 'react';
import { logout } from '@/features/auth/actions';
import { DeleteAccountDialog } from '@/features/auth/components/delete-account-dialog';

type UserMenuProps = {
  user: { name: string; email: string; image: string | null };
};

export function UserMenu({ user }: UserMenuProps) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [isSigningOut, startSignOut] = useTransition();
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

  return (
    <>
      <IconButton
        aria-label="Account menu"
        aria-haspopup="menu"
        aria-expanded={Boolean(anchor)}
        onClick={(event) => setAnchor(event.currentTarget)}
      >
        <Avatar
          src={user.image ?? undefined}
          alt={user.name}
          sx={{ width: 34, height: 34, bgcolor: 'primary.main' }}
        >
          {user.name.charAt(0).toUpperCase()}
        </Avatar>
      </IconButton>
      <Menu
        anchorEl={anchor}
        open={Boolean(anchor)}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        <MenuItem disabled sx={{ display: 'block', '&.Mui-disabled': { opacity: 1 } }}>
          <Typography variant="subtitle2">{user.name}</Typography>
          <Typography variant="body2" color="text.secondary">
            {user.email}
          </Typography>
        </MenuItem>
        <Divider />
        <MenuItem
          disabled={isSigningOut}
          onClick={() =>
            startSignOut(async () => {
              await logout();
            })
          }
        >
          <ListItemIcon>
            <LogoutIcon fontSize="small" />
          </ListItemIcon>
          Sign out
        </MenuItem>
        <MenuItem
          onClick={() => {
            setAnchor(null);
            setIsDeleteDialogOpen(true);
          }}
          sx={{ color: 'error.main' }}
        >
          <ListItemIcon sx={{ color: 'inherit' }}>
            <PersonRemoveIcon fontSize="small" />
          </ListItemIcon>
          Delete account
        </MenuItem>
      </Menu>
      {isDeleteDialogOpen && (
        <DeleteAccountDialog email={user.email} onCancel={() => setIsDeleteDialogOpen(false)} />
      )}
    </>
  );
}
