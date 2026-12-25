using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using QuestClass.Core.Common.Persistence;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Users.Shared;
using QuestClass.Core.IntegrationTests.Infrastructure;
using Shouldly;

namespace QuestClass.Core.IntegrationTests.Features.Users
{
    public sealed class AccountsEndpointTests : IntegrationTestBase
    {
        private const string Url = "/api/core/admin/users";

        public AccountsEndpointTests(IntegrationTestFixture fixture)
            : base(fixture)
        {
        }

        [Fact]
        public async Task List_ShouldShowActiveAccountsInPolishOrderWithTheShapeTheFrontendReads()
        {
            var admin = await AddUserAsync("admin", Role.Admin, "Anna", "Administratorka");
            await AddUserAsync("dabrowska", firstName: "Ewa", lastName: "Dąbrowska");
            await AddUserAsync("cwik", firstName: "Jan", lastName: "Ćwik");
            await AddUserAsync("cebula", firstName: "Adam", lastName: "Cebula");
            await SoftDeleteAsync(await AddUserAsync("usuniety", firstName: "Usunięty", lastName: "Bąk"));

            var response = await SendAsAsync(admin, HttpMethod.Get, Url);

            response.StatusCode.ShouldBe(HttpStatusCode.OK);
            var body = await response.Content.ReadFromJsonAsync<JsonElement>();
            body.EnumerateObject().Select(property => property.Name).ShouldBe(["items", "total", "page", "pageSize"]);
            body.GetProperty("pageSize").GetInt32().ShouldBe(25);
            // frontend/src/api/accounts.ts: AdminUser
            body.GetProperty("items")[0].EnumerateObject().Select(property => property.Name).ShouldBe(
                ["id", "login", "displayName", "firstName", "lastName", "role", "createdAt", "lastLoginAt", "deletedAt"]);
            Logins(body).ShouldBe(["admin", "cebula", "cwik", "dabrowska"]);
        }

        [Fact]
        public async Task List_ShouldFilterByQueryRoleSignInAndStatus()
        {
            var admin = await AddUserAsync("admin", Role.Admin);
            var teacher = await AddUserAsync("jkowalski", Role.Teacher, "Jan", "Kowalski");
            var student = await AddUserAsync("kwojcik", firstName: "Katarzyna", lastName: "Wójcik");
            await AddUserAsync("pzielinski", firstName: "Piotr", lastName: "Zieliński");
            await SoftDeleteAsync(await AddUserAsync("bylystudent", firstName: "Były", lastName: "Wójcik"));
            await SetLastLoginAsync(admin, new DateTimeOffset(2026, 12, 20, 0, 0, 0, TimeSpan.Zero));
            await SetLastLoginAsync(teacher, new DateTimeOffset(2026, 11, 1, 0, 0, 0, TimeSpan.Zero));
            await SetLastLoginAsync(student, new DateTimeOffset(2026, 12, 10, 0, 0, 0, TimeSpan.Zero));

            (await ListLoginsAsync(admin, "query=WOJCIK")).ShouldBe(["kwojcik"]);
            (await ListLoginsAsync(admin, "query=katarzyna%20w")).ShouldBe(["kwojcik"]);
            (await ListLoginsAsync(admin, "query=%25")).ShouldBeEmpty();
            (await ListLoginsAsync(admin, "role=teacher")).ShouldBe(["jkowalski"]);
            (await ListLoginsAsync(admin, "lastLoginBefore=2026-12-15T00:00:00Z")).ShouldBe(["jkowalski", "kwojcik"]);
            (await ListLoginsAsync(admin, "neverLoggedIn=true")).ShouldBe(["pzielinski"]);
            (await ListLoginsAsync(admin, "status=deleted")).ShouldBe(["bylystudent"]);
            (await ListLoginsAsync(admin, "status=deleted&query=wojcik")).ShouldBe(["bylystudent"]);
        }

        [Fact]
        public async Task List_ShouldPageAndCountEveryMatch()
        {
            var admin = await AddUserAsync("admin", Role.Admin, "Anna", "Administratorka");

            foreach (var name in new[] { "Bąk", "Cebula", "Dąbrowska", "Ewert" })
            {
                await AddUserAsync(name.ToLowerInvariant().Replace('ą', 'a'), firstName: "Jan", lastName: name);
            }

            var body = await ListAsync(admin, "role=student&page=2&pageSize=3");

            body.GetProperty("total").GetInt32().ShouldBe(4);
            body.GetProperty("page").GetInt32().ShouldBe(2);
            Logins(body).ShouldBe(["ewert"]);
        }

        [Theory]
        [InlineData("role=nauczyciel", "Role")]
        [InlineData("lastLoginBefore=wczoraj", "LastLoginBefore")]
        [InlineData("lastLoginBefore=2026-12-01T00:00:00Z&neverLoggedIn=true", "LastLoginBefore")]
        [InlineData("neverLoggedIn=tak", "NeverLoggedIn")]
        [InlineData("status=all", "Status")]
        [InlineData("page=0", "Page")]
        [InlineData("pageSize=101", "PageSize")]
        public async Task List_WithAWrongFilter_ShouldReturnBadRequestNamingIt(string query, string field)
        {
            var admin = await AddUserAsync("admin", Role.Admin);

            var response = await SendAsAsync(admin, HttpMethod.Get, $"{Url}?{query}");

            var problem = await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest);
            problem.GetProperty("errors").EnumerateObject().Select(error => error.Name).ShouldBe([field]);
        }

        [Fact]
        public async Task Get_ShouldShowTheAccountAndItsGroupsActiveOnesFirst()
        {
            var admin = await AddUserAsync("admin", Role.Admin);
            var teacher = await AddUserAsync("jkowalski", Role.Teacher);
            var student = await AddUserAsync("kwojcik", firstName: "Katarzyna", lastName: "Wójcik");
            var archivedAt = new DateTimeOffset(2026, 6, 30, 12, 0, 0, TimeSpan.Zero);
            var archived = await AddGroupAsync(teacher, "Algorytmy 2025", archivedAt);
            var databases = await AddGroupAsync(teacher, "Bazy danych");
            var algorithms = await AddGroupAsync(teacher, "Algorytmy");
            var removed = await AddGroupAsync(teacher, "Usunięta");
            foreach (var group in new[] { archived, databases, algorithms, removed })
            {
                await AddGroupMemberAsync(group, student);
            }

            await SoftDeleteAsync(removed);

            var response = await SendAsAsync(admin, HttpMethod.Get, $"{Url}/KWojcik");

            response.StatusCode.ShouldBe(HttpStatusCode.OK);
            var account = (await response.Content.ReadFromJsonAsync<AdminUserDetailResponse>())!;
            account.Login.ShouldBe("kwojcik");
            account.DisplayName.ShouldBe("Katarzyna Wójcik");
            account.Role.ShouldBe("student");
            account.Groups.ShouldBe([
                new AdminUserGroupResponse(algorithms.Id, "Algorytmy", "student", null),
                new AdminUserGroupResponse(databases.Id, "Bazy danych", "student", null),
                new AdminUserGroupResponse(archived.Id, "Algorytmy 2025", "student", archivedAt)
            ]);

            var teacherCard = await (await SendAsAsync(admin, HttpMethod.Get, $"{Url}/jkowalski"))
                .Content.ReadFromJsonAsync<AdminUserDetailResponse>();
            teacherCard!.Groups.Select(group => group.Relation).Distinct().ShouldBe(["teacher"]);
        }

        [Fact]
        public async Task Get_WhenNoAccountHasTheLogin_ShouldReturnNotFound()
        {
            var admin = await AddUserAsync("admin", Role.Admin);

            var problem = await (await SendAsAsync(admin, HttpMethod.Get, $"{Url}/nieznany"))
                .ShouldBeProblemAsync(HttpStatusCode.NotFound);

            problem.Title().ShouldBe("Users.NotFound");
        }

        [Fact]
        public async Task Delete_ShouldEndTheSessionsAndKeepTheAccountOutOfSignInListsAndSearch()
        {
            var admin = await AddUserAsync("admin", Role.Admin);
            var teacher = await AddUserAsync("nauczyciel", Role.Teacher);
            var student = await AddUserAsync("student", firstName: "Ewa", lastName: "Nowak");
            var group = await AddGroupAsync(teacher);
            await AddGroupMemberAsync(group, student);
            var sessions = new SessionClient(Client);
            var (_, refreshCookie) = await sessions.LoginAsync("student");

            var response = await SendAsAsync(admin, HttpMethod.Delete, $"{Url}/student");

            response.StatusCode.ShouldBe(HttpStatusCode.NoContent);
            (await sessions.RefreshAsync(refreshCookie)).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
            (await Client.PostAsJsonAsync("/api/core/auth/login", new { login = "student", password = FakeLdapAuthenticator.Password }))
                .StatusCode.ShouldBe(HttpStatusCode.Forbidden);
            (await ListLoginsAsync(admin, "")).ShouldNotContain("student");
            (await ListLoginsAsync(admin, "status=deleted")).ShouldBe(["student"]);
            var found = await (await SendAsAsync(teacher, HttpMethod.Get, "/api/core/students?query=nowak"))
                .Content.ReadFromJsonAsync<JsonElement>();
            found.GetArrayLength().ShouldBe(0);

            var card = await (await SendAsAsync(admin, HttpMethod.Get, $"{Url}/student"))
                .Content.ReadFromJsonAsync<AdminUserDetailResponse>();
            card!.DeletedAt.ShouldNotBeNull();
            card.Groups.ShouldHaveSingleItem().Id.ShouldBe(group.Id);
        }

        [Fact]
        public async Task Delete_AndSignInAgain_ShouldBeLoggedWithTheReason()
        {
            var admin = await AddUserAsync("admin", Role.Admin);
            var student = await AddUserAsync("student", firstName: "Ewa", lastName: "Nowak");

            (await SendAsAsync(admin, HttpMethod.Delete, $"{Url}/student")).StatusCode.ShouldBe(HttpStatusCode.NoContent);
            (await SendAsAsync(admin, HttpMethod.Delete, $"{Url}/student")).StatusCode.ShouldBe(HttpStatusCode.NoContent);
            await Client.PostAsJsonAsync("/api/core/auth/login", new { login = "student", password = FakeLdapAuthenticator.Password });

            var events = await StoredEventsAsync();
            events.Select(auditEvent => auditEvent.Type)
                .ShouldBe([AuditEventTypes.AccountDeleted, AuditEventTypes.LoginFailed]);
            events[0].ActorId.ShouldBe(admin.Id);
            events[0].TargetId.ShouldBe(student.Id.ToString());
            events[0].TargetLabel.ShouldBe("Ewa Nowak (student)");
            JsonDocument.Parse(events[1].Details).RootElement.GetProperty("reason").GetString()
                .ShouldBe("account_deleted");
        }

        [Fact]
        public async Task Delete_AnAdminAccount_ShouldBeRefusedEvenForOneself()
        {
            var admin = await AddUserAsync("admin", Role.Admin);
            await AddUserAsync("admin2", Role.Admin);

            foreach (var login in new[] { "admin", "admin2" })
            {
                var problem = await (await SendAsAsync(admin, HttpMethod.Delete, $"{Url}/{login}"))
                    .ShouldBeProblemAsync(HttpStatusCode.Conflict);
                problem.Title().ShouldBe("Users.AdminRoleLocked");
            }

            (await StoredEventsAsync()).ShouldBeEmpty();
        }

        [Fact]
        public async Task Delete_ATeacherWithActiveGroups_ShouldBeRefusedUntilTheyAreArchived()
        {
            var admin = await AddUserAsync("admin", Role.Admin);
            var teacher = await AddUserAsync("nauczyciel", Role.Teacher);
            var group = await AddGroupAsync(teacher);
            await AddGroupAsync(teacher, "Archiwum", DateTimeOffset.UtcNow);

            var refused = await SendAsAsync(admin, HttpMethod.Delete, $"{Url}/nauczyciel");

            var problem = await refused.ShouldBeProblemAsync(HttpStatusCode.Conflict);
            problem.Title().ShouldBe("Users.TeacherHasActiveGroups");
            problem.GetProperty("detail").GetString()
                .ShouldBe("The teacher still has 1 active group(s). Archive them before deleting the account.");

            (await SendAsAsync(teacher, HttpMethod.Post, $"/api/core/groups/{group.Id}/archive"))
                .StatusCode.ShouldBe(HttpStatusCode.OK);
            (await SendAsAsync(admin, HttpMethod.Delete, $"{Url}/nauczyciel"))
                .StatusCode.ShouldBe(HttpStatusCode.NoContent);
        }

        [Fact]
        public async Task Delete_WhenNoAccountHasTheLogin_ShouldReturnNotFound()
        {
            var admin = await AddUserAsync("admin", Role.Admin);

            await (await SendAsAsync(admin, HttpMethod.Delete, $"{Url}/nieznany")).ShouldBeProblemAsync(HttpStatusCode.NotFound);
        }

        [Fact]
        public async Task Restore_ShouldLetTheAccountSignInAgainAndLogItOnce()
        {
            var admin = await AddUserAsync("admin", Role.Admin);
            await AddUserAsync("student", firstName: "Ewa", lastName: "Nowak", nickname: "Ewcia");
            (await SendAsAsync(admin, HttpMethod.Delete, $"{Url}/student")).StatusCode.ShouldBe(HttpStatusCode.NoContent);

            var response = await SendAsAsync(admin, HttpMethod.Post, $"{Url}/Student/restore");
            var again = await SendAsAsync(admin, HttpMethod.Post, $"{Url}/student/restore");

            response.StatusCode.ShouldBe(HttpStatusCode.OK);
            (await response.Content.ReadFromJsonAsync<AdminUserDetailResponse>())!.DeletedAt.ShouldBeNull();
            again.StatusCode.ShouldBe(HttpStatusCode.OK);
            (await Client.PostAsJsonAsync("/api/core/auth/login", new { login = "student", password = FakeLdapAuthenticator.Password }))
                .StatusCode.ShouldBe(HttpStatusCode.OK);
            (await StoredEventsAsync()).Select(auditEvent => auditEvent.Type)
                .ShouldBe([AuditEventTypes.AccountDeleted, AuditEventTypes.AccountRestored]);
            (await StoredUserAsync("student")).Nickname.ShouldBe("Ewcia");
        }

        [Fact]
        public async Task Restore_ShouldNotBringBackTheSessionsTheDeleteEnded()
        {
            var admin = await AddUserAsync("admin", Role.Admin);
            await AddUserAsync("student", firstName: "Ewa", lastName: "Nowak");
            var sessions = new SessionClient(Client);
            var (_, refreshCookie) = await sessions.LoginAsync("student");

            (await SendAsAsync(admin, HttpMethod.Delete, $"{Url}/student")).StatusCode.ShouldBe(HttpStatusCode.NoContent);
            (await SendAsAsync(admin, HttpMethod.Post, $"{Url}/student/restore")).StatusCode.ShouldBe(HttpStatusCode.OK);

            (await sessions.RefreshAsync(refreshCookie)).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        }

        [Fact]
        public async Task Restore_WhenNoAccountHasTheLogin_ShouldReturnNotFound()
        {
            var admin = await AddUserAsync("admin", Role.Admin);

            await (await SendAsAsync(admin, HttpMethod.Post, $"{Url}/nieznany/restore"))
                .ShouldBeProblemAsync(HttpStatusCode.NotFound);
        }

        [Theory]
        [InlineData("GET", Url, Role.Teacher)]
        [InlineData("GET", Url, Role.Student)]
        [InlineData("GET", Url + "/kwojcik", Role.Teacher)]
        [InlineData("GET", Url + "/kwojcik", Role.Student)]
        [InlineData("DELETE", Url + "/kwojcik", Role.Teacher)]
        [InlineData("DELETE", Url + "/kwojcik", Role.Student)]
        [InlineData("POST", Url + "/kwojcik/restore", Role.Teacher)]
        [InlineData("POST", Url + "/kwojcik/restore", Role.Student)]
        public async Task Endpoints_ForAnyoneButAnAdmin_ShouldBeForbiddenAndChangeNothing(string method, string url, Role role)
        {
            var caller = await AddUserAsync("ktos", role);
            await AddUserAsync("kwojcik");

            var response = await SendAsAsync(caller, new HttpMethod(method), url);

            await response.ShouldBeProblemAsync(HttpStatusCode.Forbidden);
            (await StoredUserAsync("kwojcik")).IsDeleted.ShouldBeFalse();
        }

        [Theory]
        [InlineData("GET", Url)]
        [InlineData("GET", Url + "/kwojcik")]
        [InlineData("DELETE", Url + "/kwojcik")]
        [InlineData("POST", Url + "/kwojcik/restore")]
        public async Task Endpoints_WithoutAToken_ShouldBeUnauthorized(string method, string url)
        {
            var response = await Client.SendAsync(new HttpRequestMessage(new HttpMethod(method), url));

            await response.ShouldBeProblemAsync(HttpStatusCode.Unauthorized);
        }

        private async Task<JsonElement> ListAsync(User admin, string query)
        {
            var response = await SendAsAsync(admin, HttpMethod.Get, $"{Url}?{query}");

            response.StatusCode.ShouldBe(HttpStatusCode.OK);
            return await response.Content.ReadFromJsonAsync<JsonElement>();
        }

        private async Task<IReadOnlyList<string>> ListLoginsAsync(User admin, string query)
        {
            return Logins(await ListAsync(admin, query));
        }

        private static IReadOnlyList<string> Logins(JsonElement page)
        {
            return page.GetProperty("items").EnumerateArray().Select(item => item.GetProperty("login").GetString()!).ToList();
        }

        private async Task SetLastLoginAsync(User user, DateTimeOffset lastLoginAt)
        {
            using var scope = CreateScope();

            await scope.ServiceProvider.GetRequiredService<CoreDbContext>().Users
                .Where(stored => stored.Id == user.Id)
                .ExecuteUpdateAsync(setters => setters.SetProperty(stored => stored.LastLoginAt, lastLoginAt));
        }

        private async Task<User> StoredUserAsync(string login)
        {
            using var scope = CreateScope();

            return await scope.ServiceProvider.GetRequiredService<CoreDbContext>().Users
                .IgnoreQueryFilters()
                .AsNoTracking()
                .SingleAsync(user => user.Login == login);
        }

        private async Task<IReadOnlyList<AuditEvent>> StoredEventsAsync()
        {
            using var scope = CreateScope();

            return await scope.ServiceProvider.GetRequiredService<CoreDbContext>().AuditEvents
                .AsNoTracking()
                .OrderBy(auditEvent => auditEvent.At)
                .ToListAsync();
        }
    }
}
