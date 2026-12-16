using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using QuestClass.Core.Common.Persistence;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Features.Quizzes.GetQuizResults;
using QuestClass.Core.Features.Quizzes.SaveQuiz;
using QuestClass.Core.Features.Quizzes.Shared;
using QuestClass.Core.Features.Quizzes.StartAttempt;
using QuestClass.Core.IntegrationTests.Features.Courses;
using QuestClass.Core.IntegrationTests.Infrastructure;
using Shouldly;

namespace QuestClass.Core.IntegrationTests.Features.Quizzes
{
    /// <summary>
    /// A group with a quiz of two questions, and helpers that call the quiz API. The single choice ("Ile to 2 + 2?",
    /// 2 points) has the correct option "4"; the multiple choice ("Które są parzyste?", 3 points) "2" and "6".
    /// </summary>
    public abstract class QuizTestBase : CourseTestBase
    {
        protected const decimal MaxPoints = 5;

        protected QuizTestBase(IntegrationTestFixture fixture)
            : base(fixture)
        {
        }

        protected Guid SectionId { get; private set; }

        protected Guid QuizId { get; private set; }

        protected FakeGameRewards Game => Fixture.Factory.GameRewards;

        protected string SetupUrl => QuizUrl(QuizId);

        protected string MyUrl => $"/api/core/me/quizzes/{QuizId}";

        protected string QuizUrl(Guid activityId)
        {
            return $"{CourseUrl}/activities/{activityId}/quiz";
        }

        protected string AttemptUrl(Guid attemptId, string action = "")
        {
            return $"{MyUrl}/attempts/{attemptId}{action}";
        }

        /// <summary>The group and an empty quiz, as the course page creates it.</summary>
        protected async Task GivenEmptyQuizAsync(string title = "Arytmetyka", bool hidden = false)
        {
            await GivenGroupAsync();
            SectionId = (await CreateSectionAsync("Tydzień 1")).Id;
            QuizId = (await CreateActivityAsync(SectionId, new { kind = "quiz", title, hidden })).Id;
        }

        /// <summary>The group and the quiz with its two questions.</summary>
        protected async Task GivenQuizAsync(
            int attemptsAllowed = 3,
            int? timeLimitMinutes = null,
            string grading = "best",
            string reveal = "immediately",
            DateTimeOffset? closesAt = null,
            string title = "Arytmetyka")
        {
            await GivenEmptyQuizAsync(title);
            await SaveQuizAsync(Settings(attemptsAllowed, timeLimitMinutes, grading, reveal, closesAt: closesAt, questions: Questions()));
        }

        /// <summary>A body for PUT …/quiz; without <paramref name="questions"/> they stay as they are.</summary>
        protected static Dictionary<string, object?> Settings(
            int attemptsAllowed = 3,
            int? timeLimitMinutes = null,
            string grading = "best",
            string reveal = "immediately",
            DateTimeOffset? opensAt = null,
            DateTimeOffset? closesAt = null,
            object? questions = null)
        {
            var body = new Dictionary<string, object?>
            {
                ["opensAt"] = opensAt,
                ["closesAt"] = closesAt,
                ["timeLimitMinutes"] = timeLimitMinutes,
                ["attemptsAllowed"] = attemptsAllowed,
                ["grading"] = grading,
                ["reveal"] = reveal
            };

            if (questions is not null)
            {
                body["questions"] = questions;
            }

            return body;
        }

        protected static object[] Questions()
        {
            return
            [
                new
                {
                    type = "single",
                    prompt = "Ile to 2 + 2?",
                    points = 2,
                    options = new[] { new { text = "3", correct = false }, new { text = "4", correct = true } }
                },
                new
                {
                    type = "multiple",
                    prompt = "Które są parzyste?",
                    points = 3,
                    options = new[]
                    {
                        new { text = "2", correct = true },
                        new { text = "5", correct = false },
                        new { text = "6", correct = true }
                    }
                }
            ];
        }

        protected async Task<QuizSavedResponse> SaveQuizAsync(object settings)
        {
            return await ReadAsync<QuizSavedResponse>(await SendAsAsync(Teacher, HttpMethod.Put, SetupUrl, settings));
        }

        protected async Task<QuizSetupResponse> GetSetupAsync()
        {
            return await ReadAsync<QuizSetupResponse>(await SendAsAsync(Teacher, HttpMethod.Get, SetupUrl));
        }

        protected async Task<QuizResultsResponse> GetResultsAsync()
        {
            return await ReadAsync<QuizResultsResponse>(await SendAsAsync(Teacher, HttpMethod.Get, $"{SetupUrl}/results"));
        }

        protected async Task<MyQuizResponse> GetMyQuizAsync(User? student = null)
        {
            return await ReadAsync<MyQuizResponse>(await SendAsAsync(student ?? Student, HttpMethod.Get, MyUrl));
        }

        protected Task<HttpResponseMessage> TryStartAsync(User? student = null)
        {
            return SendAsAsync(student ?? Student, HttpMethod.Post, $"{MyUrl}/attempts");
        }

        /// <summary>A new attempt of the student.</summary>
        protected async Task<QuizAttemptSheetResponse> StartAsync(User? student = null)
        {
            return await ReadAsync<QuizAttemptSheetResponse>(await TryStartAsync(student), HttpStatusCode.Created);
        }

        protected async Task SaveAnswersAsync(QuizAttemptSheetResponse sheet, params string[] picked)
        {
            (await SendAsAsync(Student, HttpMethod.Put, AttemptUrl(sheet.Attempt.Id, "/answers"), Answers(sheet, picked)))
                .StatusCode.ShouldBe(HttpStatusCode.NoContent);
        }

        protected Task<HttpResponseMessage> TrySubmitAsync(
            QuizAttemptSheetResponse sheet,
            User? student = null,
            params string[] picked)
        {
            return SendAsAsync(
                student ?? Student,
                HttpMethod.Post,
                AttemptUrl(sheet.Attempt.Id, "/submit"),
                Answers(sheet, picked));
        }

        protected async Task<MyQuizResponse> SubmitAsync(QuizAttemptSheetResponse sheet, params string[] picked)
        {
            return await ReadAsync<MyQuizResponse>(await TrySubmitAsync(sheet, picked: picked));
        }

        /// <summary>A whole attempt: started and submitted with these options.</summary>
        protected async Task<MyQuizResponse> TakeAsync(params string[] picked)
        {
            return await SubmitAsync(await StartAsync(), picked);
        }

        /// <summary>The body with the options picked by their texts; every text is unique in the test quiz.</summary>
        protected static object Answers(QuizAttemptSheetResponse sheet, params string[] picked)
        {
            return new
            {
                answers = sheet.Questions.ToDictionary(
                    question => question.Id.ToString(),
                    question => question.Options
                        .Where(option => picked.Contains(option.Text))
                        .Select(option => option.Id)
                        .ToList())
            };
        }

        /// <summary>Moves the attempt's deadline, as if time had passed since it started.</summary>
        protected async Task SetDeadlineAsync(Guid attemptId, TimeSpan fromNow)
        {
            var deadline = DateTimeOffset.UtcNow + fromNow;

            using var scope = CreateScope();
            await scope.ServiceProvider.GetRequiredService<CoreDbContext>().QuizAttempts
                .Where(attempt => attempt.Id == attemptId)
                .ExecuteUpdateAsync(attempt => attempt.SetProperty(item => item.Deadline, deadline));
        }

        /// <summary>What the service does every minute.</summary>
        protected async Task SweepAsync()
        {
            using var scope = CreateScope();
            await scope.ServiceProvider.GetRequiredService<QuizSweep>().RunAsync();
        }

        protected async Task<CourseActivityResponse> QuizInCourseAsync(User caller)
        {
            return (await GetCourseAsync(caller)).Sections.SelectMany(section => section.Activities)
                .Single(activity => activity.Id == QuizId);
        }

        protected async Task ArchiveGroupAsync()
        {
            (await SendAsAsync(Teacher, HttpMethod.Post, $"/api/core/groups/{Group.Id}/archive"))
                .StatusCode.ShouldBe(HttpStatusCode.OK);
        }

        protected static async Task<T> ReadAsync<T>(HttpResponseMessage response, HttpStatusCode expected = HttpStatusCode.OK)
        {
            response.StatusCode.ShouldBe(expected, await response.Content.ReadAsStringAsync());

            return (await response.Content.ReadFromJsonAsync<T>())!;
        }
    }
}
