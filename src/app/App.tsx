import { Redirect, Route, Router, Switch } from 'wouter'

import { AddHabit } from '~/pages/add-habit'
import { EditHabit } from '~/pages/edit-habit'
import { HabitDetails } from '~/pages/habit-details'
import { Home } from '~/pages/home'
import { Settings } from '~/pages/settings'
import { Sync } from '~/pages/sync'
import { Path } from '~/shared/routes'
import { SnackbarProvider } from '~/shared/ui/Snackbar'

import { PersistenceStarter } from './PersistenceStarter'
import { SyncStarter } from './SyncStarter'
import { ThemeSynchronizer } from './ThemeSynchronizer'
import { viewTransitionHandler } from './viewTransitions'

export const App = () => {
  return (
    <SnackbarProvider>
      <PersistenceStarter />
      <SyncStarter />
      <ThemeSynchronizer />
      <Router aroundNav={viewTransitionHandler}>
        <Switch>
          <Route path={Path.Home} component={Home} />
          <Route path={Path.AddHabit} component={AddHabit} />
          <Route path={`${Path.EditHabit}/:id`} component={EditHabit} />
          <Route path={Path.Settings} component={Settings} />
          <Route path={Path.Sync} component={Sync} />
          <Route path='/:id' component={HabitDetails} />
          <Route>
            <Redirect to={Path.Home} />
          </Route>
        </Switch>
      </Router>
    </SnackbarProvider>
  )
}
