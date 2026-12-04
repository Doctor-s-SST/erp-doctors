"use client";

import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { User, LogOut, ChevronDown } from "lucide-react";

import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";

type ProfileType = {
  email: string;
  first_name: string;
  last_name: string;
  role: string;
};

export default function UserDropdown({profile}: { profile: ProfileType }) {
  const router = useRouter();

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push("/signin");
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="relative h-12 flex items-center justify-end gap-3 px-2 hover:bg-transparent">
          <div className="flex flex-col items-start text-left">
            <p className="text-sm font-medium leading-none">{profile.first_name}</p>
            <p className="text-xs leading-none text-muted-foreground mt-1">{profile.email}</p>
          </div>
          <ChevronDown className="ml-auto h-5 w-5 text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent className="w-50 mt-5" align="end" forceMount>
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={() => router.push("/profile")}>
            <User className="mr-2 h-5 w-5" />
            <span>Perfil</span>
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-destructive focus:bg-destructive focus:text-destructive-foreground" onClick={handleLogout}>
          <LogOut className="mr-2 h-5 w-5" />
          <span>Sair</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}