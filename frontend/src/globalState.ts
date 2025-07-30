import { ApiClient } from "./apiClient";
import { DataService } from "./data.service";
export class GlobslState {
  private apiCliet = new ApiClient();
  dataService = new DataService(this.apiCliet);

  constructor() {}
}
