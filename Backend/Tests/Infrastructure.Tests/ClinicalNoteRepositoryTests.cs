using Domain.Clinical;
using Infrastructure.Persistence.Repositories;
using Xunit;
using static Infrastructure.Tests.TestData;

namespace Infrastructure.Tests;

/// <summary>All data is fictitious.</summary>
public class ClinicalNoteRepositoryTests(PostgresFixture fixture) : IClassFixture<PostgresFixture>
{
    [Fact]
    public async Task ListByPatientId_PagesTheNotesOfThatPatientNewestFirst()
    {
        var patient = NewPatient();
        var other = NewPatient();
        var (user, dentist) = NewDentist();
        fixture.Save(patient, other, user, dentist);

        await using (var context = fixture.CreateContext())
        {
            var adding = new ClinicalNoteRepository(context);
            adding.Add(ClinicalNote.Create(patient.Id, dentist.Id, "Segunda", MondayAt(10, 0)));
            adding.Add(ClinicalNote.Create(patient.Id, dentist.Id, "Primera", MondayAt(9, 0)));
            adding.Add(ClinicalNote.Create(patient.Id, dentist.Id, "Tercera", MondayAt(11, 0)));
            adding.Add(ClinicalNote.Create(other.Id, dentist.Id, "De otro paciente", MondayAt(12, 0)));
            await context.SaveChangesAsync();
        }

        await using var reading = fixture.CreateContext();
        var repository = new ClinicalNoteRepository(reading);
        var first = await repository.ListByPatientIdAsync(patient.Id, page: 1, pageSize: 2);
        var second = await repository.ListByPatientIdAsync(patient.Id, page: 2, pageSize: 2);
        var pastTheEnd = await repository.ListByPatientIdAsync(patient.Id, page: int.MaxValue, pageSize: 100);

        Assert.Equal(["Tercera", "Segunda"], first.Items.Select(n => n.Text));
        Assert.Equal(["Primera"], second.Items.Select(n => n.Text));
        Assert.Empty(pastTheEnd.Items);
        Assert.All([first, second, pastTheEnd], page => Assert.Equal(3, page.TotalCount));
        Assert.Empty(reading.ChangeTracker.Entries());
    }

    [Fact]
    public async Task ListByPatientId_NotesOfTheSameMoment_DoNotRepeatAcrossPages()
    {
        var patient = NewPatient();
        var (user, dentist) = NewDentist();
        var notes = Enumerable.Range(1, 6)
            .Select(i => ClinicalNote.Create(patient.Id, dentist.Id, $"Nota {i}", MondayAt(9, 0)))
            .ToList();
        fixture.Save([patient, user, dentist, .. notes]);

        await using var context = fixture.CreateContext();
        var repository = new ClinicalNoteRepository(context);
        var read = new List<Guid>();
        for (var page = 1; page <= 3; page++)
        {
            read.AddRange((await repository.ListByPatientIdAsync(patient.Id, page, 2)).Items.Select(n => n.Id));
        }

        Assert.Equal(notes.Select(n => n.Id).Order(), read.Order());
    }
}
