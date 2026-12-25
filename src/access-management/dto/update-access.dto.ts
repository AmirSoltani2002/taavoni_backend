import { ArrayUnique, IsArray, IsIn } from 'class-validator';
import { ACTIONS } from '../actions';

export class UpdateAccessDto {
  @IsArray()
  @ArrayUnique()
  @IsIn(ACTIONS.map((action) => action.key), { each: true })
  disabledActions: string[];
}
