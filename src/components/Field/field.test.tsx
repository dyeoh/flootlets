// The props and classes in field.ts only mean something once a form
// component renders them, so their test is one axe pass over every form
// component together: a broken label, description or error link in the
// shared field contract shows up here for all of them at once.
import { render } from '@solidjs/testing-library';
import { test } from 'vitest';

import { expectNoAxeViolations } from '../../test/axe';
import { Checkbox } from '../Checkbox/Checkbox';
import { QuantityStepper } from '../QuantityStepper/QuantityStepper';
import { RadioGroup } from '../RadioGroup/RadioGroup';
import { Select } from '../Select/Select';
import { TextArea, TextField } from '../TextField/TextField';

test('form components have no accessibility violations', async () => {
  const { container } = render(() => (
    <form>
      <TextField label="Email" error="Enter an email address" />
      <TextArea label="Notes" description="Anything we should know?" />
      <Select label="Size" options={[{ value: 's', label: 'Small' }]} />
      <Checkbox label="Send me offers" />
      <RadioGroup
        label="Delivery"
        options={[
          { value: 'd', label: 'Delivery' },
          { value: 'p', label: 'Pickup' },
        ]}
      />
      <QuantityStepper label="Quantity" max={5} />
    </form>
  ));
  await expectNoAxeViolations(container);
});
