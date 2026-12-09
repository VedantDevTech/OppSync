import Link from "next/link";
import { redirect } from "next/navigation";
import { MapPin, Settings, ShieldCheck, Sparkles } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getInitials } from "@/lib/utils";
import { getCurrentWorkspaceUser } from "@/services/user-foundation.service";

export const metadata = {
  title: "My Profile",
};

export default async function ProfilePage() {
  const { userId, email, bundle } = await getCurrentWorkspaceUser();
  if (!userId) redirect("/sign-in");

  const profile = bundle.profile;
  const career = bundle.careerProfile;
  const userEmail = email ?? profile?.email ?? "";
  const fullName = profile?.full_name || "OppSync Member";

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#E2E8F0] bg-white p-6 sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <Avatar className="h-14 w-14">
            {profile?.avatar_url ? (
              <AvatarImage src={profile.avatar_url} alt={fullName} />
            ) : null}
            <AvatarFallback className="text-base">
              {getInitials(fullName, userEmail)}
            </AvatarFallback>
          </Avatar>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold text-[#0F172A]">
                {fullName}
              </h1>
              <Badge variant="success">
                <ShieldCheck className="h-3 w-3" />
                Private Profile
              </Badge>
            </div>
            <p className="text-xs text-[#64748B]">{userEmail}</p>
            <p className="mt-1 inline-flex items-center gap-1 text-xs text-[#64748B]">
              <MapPin className="h-3.5 w-3.5" />
              {[profile?.city, profile?.country].filter(Boolean).join(", ") ||
                "Location not set"}{" "}
              · {profile?.timezone ?? "UTC"}
            </p>
          </div>
        </div>

        <div className="flex gap-2">
          <Button size="sm" variant="outline" asChild>
            <Link href="/onboarding">Revisit Onboarding</Link>
          </Button>
          <Button size="sm" asChild>
            <Link href="/settings">
              <Settings className="h-3.5 w-3.5" />
              Edit Profile
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Education &amp; Background</CardTitle>
            <CardDescription>
              Stored privately in your Career Profile.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            <div className="flex justify-between border-b border-[#F1F5F9] pb-2">
              <span className="text-[#64748B]">Institution</span>
              <span className="font-medium text-[#0F172A]">
                {career?.institution || "Not set"}
              </span>
            </div>
            <div className="flex justify-between border-b border-[#F1F5F9] pb-2">
              <span className="text-[#64748B]">Degree</span>
              <span className="font-medium text-[#0F172A]">
                {career?.degree || "Not set"}
              </span>
            </div>
            <div className="flex justify-between border-b border-[#F1F5F9] pb-2">
              <span className="text-[#64748B]">Graduation Year</span>
              <span className="font-medium text-[#0F172A]">
                {career?.graduation_year ?? "Not set"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Status</span>
              <span className="font-medium text-[#0F172A]">
                {career?.professional_status || "Not set"}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#4F46E5]" />
              Interests, Skills &amp; Goals
            </CardTitle>
            <CardDescription>
              Personalization signals for upcoming OppSync modules.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div>
              <div className="font-medium text-[#64748B]">Career Interests</div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {career?.career_interests?.length ? (
                  career.career_interests.map((item) => (
                    <Badge key={item} variant="brand">
                      {item}
                    </Badge>
                  ))
                ) : (
                  <span className="text-[#94A3B8]">None added yet</span>
                )}
              </div>
            </div>
            <div>
              <div className="font-medium text-[#64748B]">Existing Skills</div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {career?.existing_skills?.length ? (
                  career.existing_skills.map((s) => (
                    <Badge key={s.name}>{s.name}</Badge>
                  ))
                ) : (
                  <span className="text-[#94A3B8]">None added yet</span>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
