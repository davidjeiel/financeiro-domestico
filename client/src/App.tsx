import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useIsMobile } from "@/hooks/useMobile";
import NotFound from "@/pages/NotFound";
import Dashboard from "@/pages/Dashboard";
import Lancamentos from "@/pages/Lancamentos";
import CreditCards from "@/pages/CreditCards";
import Reports from "@/pages/Reports";
import Calendar from "@/pages/Calendar";
import Settings from "@/pages/Settings";
import Export from "@/pages/Export";
import Filters from "@/pages/Filters";
import AllWorkspaces from "@/pages/AllWorkspaces";
import CompetencyConfig from "@/pages/CompetencyConfig";
import RecurringAndInstallments from "@/pages/RecurringAndInstallments";
import AccountsManagement from "@/pages/AccountsManagement";
import CategoriesManagement from "@/pages/CategoriesManagement";
import { WorkspacesPage } from "@/pages/WorkspacesPage";
import { JoinWorkspacePage } from "@/pages/JoinWorkspacePage";
import { Redirect, Route, Router, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";

// Remove trailing slash so wouter receives "" (root) or "/financeiro-domestico"
const routerBase = (import.meta.env.VITE_BASE_URL ?? "/").replace(/\/$/, "");

function AppRouter() {
  return (
    <Router base={routerBase}>
      <Switch>
        <Route path={"/"} component={Home} />
        <Route path={"/dashboard"} component={Dashboard} />
        <Route path="/lancamentos" component={Lancamentos} />
        <Route path="/todas-areas" component={AllWorkspaces} />
        <Route path={"/cards"} component={CreditCards} />
        {/* Faturas agora ficam em Cartões */}
        <Route path={"/invoices"}>
          <Redirect to="/cards" />
        </Route>
        <Route path={"/calendar"} component={Calendar} />
        <Route path={"/reports"} component={Reports} />
        <Route path={"/export"} component={Export} />
        <Route path={"/filters"} component={Filters} />
        <Route path={"/competency-config"} component={CompetencyConfig} />
        <Route path={"/recurring-installments"} component={RecurringAndInstallments} />
        <Route path={"/accounts"} component={AccountsManagement} />
        <Route path={"/categories"} component={CategoriesManagement} />
        <Route path={"/workspaces"} component={WorkspacesPage} />
        <Route path={"/join/:id"} component={JoinWorkspacePage} />
        <Route path={"/shared-accounts"}>
          <Redirect to="/workspaces" />
        </Route>
        <Route path={"/settings"} component={Settings} />
        <Route path={"/404"} component={NotFound} />
        {/* Final fallback route */}
        <Route component={NotFound} />
      </Switch>
    </Router>
  );
}

/** No celular os avisos saem no topo: embaixo cobririam a navegação e os botões dos formulários. */
function AppToaster() {
  return <Toaster position={useIsMobile() ? "top-center" : "bottom-right"} />;
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider
        defaultTheme="light"
        // switchable
      >
        <TooltipProvider>
          <AppToaster />
          <AppRouter />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
