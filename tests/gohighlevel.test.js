const axios = require("axios");
const GoHighLevelClient = require("../src/integrations/crm/gohighlevel");

jest.mock("axios");

describe("GoHighLevelClient", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("createContact sends locationId and payload", async () => {
    axios.mockResolvedValueOnce({ data: { contact: { id: "c1" } } });

    const client = new GoHighLevelClient({ apiKey: "key", locationId: "loc" });
    const result = await client.createContact({ firstName: "Jane", phone: "+123" });

    expect(axios).toHaveBeenCalledWith(
      expect.objectContaining({ method: "POST", url: "/contacts/" }),
    );
    expect(result.id).toBe("c1");
  });

  test("upsertContact updates when contact exists", async () => {
    axios
      .mockResolvedValueOnce({ data: { contacts: [{ id: "c-existing" }] } })
      .mockResolvedValueOnce({ data: { contact: { id: "c-existing" } } });

    const client = new GoHighLevelClient({ apiKey: "key", locationId: "loc" });
    const result = await client.upsertContact({ phone: "+123", firstName: "Jane" });

    expect(result.id || result.contact?.id).toBe("c-existing");
  });

  test("createOpportunity posts to opportunities endpoint", async () => {
    axios.mockResolvedValueOnce({ data: { opportunity: { id: "o1" } } });

    const client = new GoHighLevelClient({ apiKey: "key", locationId: "loc" });
    const result = await client.createOpportunity({
      pipelineId: "p1",
      pipelineStageId: "s1",
      contactId: "c1",
      name: "Deal",
    });

    expect(axios).toHaveBeenCalledWith(
      expect.objectContaining({ method: "POST", url: "/opportunities/" }),
    );
    expect(result.id).toBe("o1");
  });

  test("request returns { success, data, error } on success", async () => {
    axios.mockResolvedValueOnce({ data: { contact: { id: "c2" } } });

    const client = new GoHighLevelClient({ apiKey: "key", locationId: "loc" });
    const result = await client.request("GET", "/contacts/c2");

    expect(result.success).toBe(true);
    expect(result.data).toEqual({ contact: { id: "c2" } });
    expect(result.error).toBeNull();
  });

  test("request returns { success: false } on API error", async () => {
    axios.mockRejectedValueOnce({
      response: { data: { message: "Not found" } },
      message: "Request failed",
    });

    const consoleSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    const client = new GoHighLevelClient({ apiKey: "key", locationId: "loc" });
    const result = await client.request("GET", "/contacts/nonexistent");
    consoleSpy.mockRestore();

    expect(result.success).toBe(false);
    expect(result.data).toBeNull();
    expect(result.error).toBeTruthy();
  });

  test("request returns { success: false } when API key is missing", async () => {
    const client = new GoHighLevelClient({ locationId: "loc" });
    delete client.apiKey;
    const result = await client.request("GET", "/contacts/c2");

    expect(result.success).toBe(false);
    expect(result.error).toContain("API key");
  });

  test("extractResult extracts nested entity key", () => {
    const client = new GoHighLevelClient({ apiKey: "key", locationId: "loc" });
    const result = client.extractResult(
      { success: true, data: { contact: { id: "c1" } }, error: null },
      "contact",
    );
    expect(result).toEqual({ id: "c1" });
  });

  test("extractResult returns null on failure", () => {
    const client = new GoHighLevelClient({ apiKey: "key", locationId: "loc" });
    const result = client.extractResult(
      { success: false, data: null, error: "fail" },
      "contact",
    );
    expect(result).toBeNull();
  });
});
