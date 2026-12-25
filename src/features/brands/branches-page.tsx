import { useState } from "react"
import { useMutation, useQuery } from "@apollo/client/react"
import { Link, Navigate } from "@tanstack/react-router"

import { ErrorState } from "@/components/content-state"
import { useLanguage } from "@/components/language-provider"
import { SectionPage } from "@/components/layout/section-page"
import { LoadingState } from "@/components/loading-state"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { StatusBadge } from "@/components/ui/status-badge"
import { toast } from "@/components/ui/toaster"
import { mutationMessage } from "@/features/menu/model"
import { StaffDialog } from "@/features/staff/modals/staff-dialog"
import { fill } from "@/features/subscriptions/model"
import type { RestaurantRole } from "@/lib/auth-token"
import { ROLE_LABELS, rolesLabel, TEAM_ROLES } from "@/lib/roles"
import { BranchSwitcher } from "./branch-switcher"
import {
  ASSIGN_STAFF,
  BRAND_TEAM,
  branchPlace,
  MY_BRANCHES,
  REMOVE_STAFF,
} from "./model"
import type { BrandPerson, MyBranch } from "./model"

function AddBranchDialog({
  person,
  branches,
  onClose,
}: {
  person: BrandPerson
  branches: MyBranch[]
  onClose: () => void
}) {
  const { t } = useLanguage()
  const [branchId, setBranchId] = useState(branches[0]?.id ?? "")
  const [role, setRole] = useState<RestaurantRole>("CASHIER")
  const [error, setError] = useState<string | null>(null)
  const [assign, { loading }] = useMutation(ASSIGN_STAFF, {
    refetchQueries: [BRAND_TEAM],
    awaitRefetchQueries: true,
  })

  async function save() {
    setError(null)
    try {
      const { staffId } = person.branches[0]
      await assign({ variables: { staffId, branchId, role } })
      onClose()
    } catch (failure) {
      setError(mutationMessage(failure, "Could not add the branch."))
    }
  }

  return (
    <StaffDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={fill(t("Add a branch for {name}"), { name: person.name })}
      description={t("They sign in there with the PIN they already use.")}
      footer={
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button
            type="button"
            disabled={loading || !branchId}
            onClick={() => void save()}
          >
            {t("Add branch")}
          </Button>
        </div>
      }
    >
      <div className="space-y-5 text-sm font-medium">
        <div className="space-y-1.5">
          <label htmlFor="assign-branch">{t("Branch")}</label>
          <Select
            value={branchId}
            onValueChange={(value) => setBranchId(value ?? "")}
          >
            <SelectTrigger id="assign-branch" className="w-full">
              <SelectValue>
                {branches.find(({ id }) => id === branchId)?.name}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {branches.map((branch) => (
                <SelectItem key={branch.id} value={branch.id}>
                  {branch.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="assign-role">{t("Role")}</label>
          <Select
            value={role}
            onValueChange={(value) => setRole(value as RestaurantRole)}
          >
            <SelectTrigger id="assign-role" className="w-full">
              <SelectValue>{t(ROLE_LABELS[role])}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {TEAM_ROLES.map((option) => (
                <SelectItem key={option} value={option}>
                  {t(ROLE_LABELS[option])}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {error && (
          <p role="alert" className="text-sm font-normal text-destructive">
            {t(error)}
          </p>
        )}
      </div>
    </StaffDialog>
  )
}

/** Every branch and everyone who works at one. For people who run the brand. */
export function BranchesPage() {
  const { t } = useLanguage()
  const mine = useQuery(MY_BRANCHES, { fetchPolicy: "cache-and-network" })
  const brand = mine.data?.myBrand
  const branches = mine.data?.myBranches ?? []
  const team = useQuery(BRAND_TEAM, {
    skip: !brand?.isAdmin,
    fetchPolicy: "cache-and-network",
  })
  const [remove, removing] = useMutation(REMOVE_STAFF, {
    refetchQueries: [BRAND_TEAM],
    awaitRefetchQueries: true,
  })
  const [switching, setSwitching] = useState(false)
  const [adding, setAdding] = useState<BrandPerson | null>(null)
  const people = team.data?.brandTeam ?? []
  const otherBranches = (person: BrandPerson) =>
    branches.filter(
      ({ id }) => !person.branches.some(({ branchId }) => branchId === id)
    )

  if (mine.error && !mine.data)
    return (
      <SectionPage title="Branches" description="">
        <ErrorState
          title="Could not load your branches."
          onRetry={() => mine.refetch()}
        />
      </SectionPage>
    )
  if (!mine.data) return <LoadingState label="branches" />
  if (!brand?.isAdmin) return <Navigate to="/overview" replace />

  async function removeFrom(person: BrandPerson, staffId: string) {
    try {
      await remove({ variables: { staffId } })
      toast({
        title: `${person.name} no longer works there.`,
        status: "success",
      })
    } catch (failure) {
      toast({
        title: mutationMessage(failure, "Could not remove the branch."),
        status: "error",
      })
    }
  }

  return (
    <SectionPage
      title={brand.name}
      description="Your branches, and who works at each one."
    >
      <div className="mt-6 flex flex-wrap gap-2">
        <Button
          variant="outline"
          nativeButton={false}
          render={<Link to="/branches/menu" />}
        >
          {t("Shared menu")}
        </Button>
        <Button
          variant="outline"
          nativeButton={false}
          render={<Link to="/branches/sales" />}
        >
          {t("Item sales by branch")}
        </Button>
      </div>
      <section className="mt-8">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold tracking-[-0.025em]">
            {t("Branches")}
          </h2>
          <Button variant="outline" onClick={() => setSwitching(true)}>
            {t("Switch branch")}
          </Button>
        </div>
        <ul className="mt-3 divide-y divide-border/70">
          {branches.map((branch) => (
            <li
              key={branch.id}
              className="flex items-center justify-between gap-4 py-3 text-sm"
            >
              <div className="min-w-0">
                <p className="truncate font-medium">{branch.name}</p>
                <p className="truncate text-muted-foreground">
                  {[branch.code, branchPlace(branch)]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              {branch.suspended ? (
                <StatusBadge tone="destructive">{t("Suspended")}</StatusBadge>
              ) : branch.current ? (
                <StatusBadge tone="info">{t("You're here")}</StatusBadge>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-10">
        <h2 className="text-lg font-semibold tracking-[-0.025em]">
          {t("Staff")}
        </h2>
        {team.error && !team.data ? (
          <ErrorState
            title="Could not load staff."
            onRetry={() => team.refetch()}
          />
        ) : !team.data ? (
          <LoadingState label="staff" />
        ) : (
          <ul className="mt-3 divide-y divide-border/70">
            {people.map((person) => {
              const owner = person.branches.some(({ roles }) =>
                roles.includes("OWNER")
              )
              return (
                <li
                  key={person.id}
                  className="flex flex-wrap items-start justify-between gap-3 py-4 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium">{person.name}</p>
                    <ul className="mt-1 space-y-1 text-muted-foreground">
                      {person.branches.map((place) => (
                        <li
                          key={place.staffId}
                          className="flex flex-wrap items-center gap-x-2"
                        >
                          <span>
                            {place.branchName} ·{" "}
                            {rolesLabel(
                              { role: place.roles[0], roles: place.roles },
                              t
                            )}
                          </span>
                          {place.removable && (
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={removing.loading}
                              aria-label={`${t("Remove")} ${person.name}, ${place.branchName}`}
                              onClick={() =>
                                void removeFrom(person, place.staffId)
                              }
                            >
                              {t("Remove")}
                            </Button>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                  {!owner && otherBranches(person).length > 0 && (
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label={`${t("Add branch")}, ${person.name}`}
                      onClick={() => setAdding(person)}
                    >
                      {t("Add branch")}
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </section>
      <BranchSwitcher open={switching} onOpenChange={setSwitching} />
      {adding && (
        <AddBranchDialog
          person={adding}
          branches={otherBranches(adding)}
          onClose={() => setAdding(null)}
        />
      )}
    </SectionPage>
  )
}
